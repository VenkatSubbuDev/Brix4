-- Agents can chat with a lead who came from Brix4, not only answer one who started a chat.
-- Needs to know which Brix4 account a lead belongs to, so every enquiry now keeps that link.
-- Every enquiry also records its listing, so a listing can show everyone who asked about it.

-- Written only by the functions below. Agents never read it: they see whether a lead can get messages, not the account.
create table public.lead_buyers (
  lead_id uuid primary key references public.leads(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index lead_buyers_buyer_idx on public.lead_buyers (buyer_id);
alter table public.lead_buyers enable row level security;
revoke all on public.lead_buyers from anon, authenticated;

create index if not exists lead_interactions_property_idx on public.lead_interactions (property_id) where property_id is not null;

-- As in 20261208000000, plus: the note keeps its listing, and a signed-in buyer's account is linked to the lead.
create or replace function public.record_outside_lead(
  p_org uuid,
  p_name text,
  p_phone text,
  p_email text,
  p_message text,
  p_property_id uuid,
  p_source text,
  p_label text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead uuid;
  v_property uuid;
  v_title text;
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_message text := nullif(btrim(coalesce(p_message, '')), '');
begin
  if length(v_name) < 1 or length(v_name) > 120 then
    raise exception 'Enter your name';
  end if;
  if length(v_phone) > 20 or length(regexp_replace(v_phone, '\D', '', 'g')) < 10 then
    raise exception 'Enter a valid phone number';
  end if;
  if v_message is not null and length(v_message) > 2000 then
    v_message := left(v_message, 2000);
  end if;
  if v_email is not null and (length(v_email) > 200 or v_email not like '%_@_%') then
    v_email := null;
  end if;

  select p.id, p.title into v_property, v_title
  from public.properties p
  where p.id = p_property_id and p.org_id = p_org;

  insert into public.leads (org_id, full_name, phone, email, source, status, property_id, notes, created_by, next_follow_up_at)
  values (p_org, v_name, v_phone, v_email, p_source, 'new', v_property, v_message, null, now())
  on conflict (org_id, phone_normalized) do nothing
  returning id into v_lead;

  if v_lead is null then
    select l.id into v_lead
    from public.leads l
    where l.org_id = p_org and l.phone_normalized = public.normalize_in_phone(v_phone);

    update public.leads
    set next_follow_up_at = now()
    where id = v_lead and status not in ('won', 'lost');
  end if;

  insert into public.lead_interactions (org_id, lead_id, property_id, kind, note, created_by)
  values (p_org, v_lead, v_property, 'note', p_label || coalesce(' about ' || v_title, '') || coalesce(': ' || v_message, ''), null);

  -- The first account stays: phone numbers aren't checked, so a later account can't take over the lead's chat.
  if auth.uid() is not null and not exists (
    select 1 from public.organization_members m where m.org_id = p_org and m.user_id = auth.uid()
  ) then
    insert into public.lead_buyers (lead_id, buyer_id) values (v_lead, auth.uid()) on conflict (lead_id) do nothing;
  end if;

  return v_lead;
end;
$$;
revoke all on function public.record_outside_lead(uuid, text, text, text, text, uuid, text, text) from public, anon, authenticated;

-- Leads from before this: whoever chatted, then whoever contacted this agency with the same number.
insert into public.lead_buyers (lead_id, buyer_id)
select distinct on (c.lead_id) c.lead_id, c.buyer_id
from public.conversations c where c.lead_id is not null
order by c.lead_id, c.created_at
on conflict do nothing;

insert into public.lead_buyers (lead_id, buyer_id)
select distinct on (l.id) l.id, x.user_id
from (
  select e.user_id, e.property_id, e.created_at from public.buyer_enquiries e
  union all
  select a.user_id, a.target_id, a.first_at from public.buyer_activity a where a.target_kind = 'property' and a.action in ('call', 'whatsapp')
) x
join public.properties p on p.id = x.property_id
join public.profiles pr on pr.id = x.user_id
join public.leads l on l.org_id = p.org_id and l.phone_normalized = public.normalize_in_phone(pr.phone)
where not exists (select 1 from public.organization_members m where m.org_id = l.org_id and m.user_id = x.user_id)
order by l.id, x.created_at
on conflict do nothing;

-- For the Chat button: the lead's latest chat, if any, and whether a message can reach them.
create or replace function public.lead_chat(p_lead uuid)
returns table (conversation_id uuid, can_message boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.id is not null or exists (select 1 from public.lead_buyers b where b.lead_id = p_lead)
  from (select 1) one
  left join lateral (
    select v.id from public.conversations v where v.lead_id = p_lead order by v.last_message_at desc limit 1
  ) c on true
  where public.can_access_lead(p_lead);
$$;

-- The agent's message to a lead. The first one opens the chat; nothing shows to the customer before that.
create or replace function public.message_lead(p_lead uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.leads;
  v_buyer uuid;
  v_title text;
  v_conv uuid;
begin
  if not public.can_access_lead(p_lead) then
    raise exception 'Lead not found' using errcode = '42501';
  end if;
  select * into l from public.leads where id = p_lead for update; -- two quick taps open one chat
  select c.id into v_conv from public.conversations c where c.lead_id = p_lead order by c.last_message_at desc limit 1;
  if v_conv is null then
    select b.buyer_id into v_buyer from public.lead_buyers b where b.lead_id = p_lead;
    if v_buyer is null then
      raise exception 'This lead has no Brix4 account, so a message can''t reach them';
    end if;
    select p.title into v_title from public.properties p where p.id = l.property_id;
    insert into public.conversations (org_id, property_id, buyer_id, lead_id, title, buyer_name, buyer_read_at)
    values (l.org_id, l.property_id, v_buyer, l.id, coalesce(v_title, 'Your enquiry'), left(l.full_name, 120), now() - interval '1 minute')
    on conflict (org_id, buyer_id, property_id) do update set lead_id = coalesce(public.conversations.lead_id, excluded.lead_id)
    returning id into v_conv;
  end if;
  perform public.send_chat_message(v_conv, p_body);
  return v_conv;
end;
$$;

revoke all on function public.lead_chat(uuid), public.message_lead(uuid, text) from public, anon;
grant execute on function public.lead_chat(uuid), public.message_lead(uuid, text) to authenticated;
