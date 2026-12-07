-- Phase 4: deals and commission (table exists since schema v2), rentals with renewal reminders,
-- site-visit booking from brix4.com, in-app notifications, buyer–agent chat.

-- ---------------------------------------------------------------------------
-- Notifications (in-app). Rows are written only by database functions; users read and mark their own.
-- ---------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  org_id uuid references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('enquiry', 'visit_booked', 'lead_assigned', 'message', 'rental_renewal')),
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
alter table public.notifications enable row level security;
create policy "Users read their notifications" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "Users mark their notifications" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Users clear their notifications" on public.notifications for delete to authenticated using (user_id = auth.uid());
revoke insert, update on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Notify an agency's owners and managers, plus one more user (the lead's assignee), never twice.
create or replace function public.notify_org(p_org uuid, p_extra_user uuid, p_kind text, p_title text, p_body text, p_link text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, org_id, kind, title, body, link)
  select distinct u, p_org, p_kind, left(p_title, 200), left(p_body, 500), p_link
  from (
    select m.user_id as u from public.organization_members m where m.org_id = p_org and m.role in ('owner', 'manager')
    union
    select m.user_id from public.organization_members m where m.org_id = p_org and m.user_id = p_extra_user
  ) x;
$$;
revoke all on function public.notify_org(uuid, uuid, text, text, text, text) from public, anon, authenticated;

-- Where an agency's people open a lead: the agent app, or brix4.com for private owners.
create or replace function public.org_link(p_org uuid, p_path text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when o.kind <> 'owner' then 'https://agent.brix4.com' || p_path
    when p_path like '/dashboard/messages/%' then 'https://brix4.com/my-listings' || substr(p_path, 11)
    else 'https://brix4.com/my-listings' end
  from public.organizations o where o.id = p_org;
$$;
revoke all on function public.org_link(uuid, text) from public, anon, authenticated;

-- New portal / website enquiry: in-app notification next to the existing email.
create or replace function public.notify_new_enquiry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads;
begin
  if new.kind <> 'note' or new.created_by is not null then
    return new;
  end if;
  select * into v_lead from public.leads where id = new.lead_id;
  perform public.notify_org(new.org_id, v_lead.assigned_to, 'enquiry', 'New enquiry: ' || v_lead.full_name, left(new.note, 300),
    public.org_link(new.org_id, '/dashboard/leads/' || v_lead.id));
  return new;
end;
$$;
drop trigger if exists lead_interactions_enquiry_notify on public.lead_interactions;
create trigger lead_interactions_enquiry_notify
after insert on public.lead_interactions
for each row execute function public.notify_new_enquiry();

-- A lead given to someone else: tell them.
create or replace function public.notify_lead_assigned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assigned_to is not null and new.assigned_to is distinct from old.assigned_to and new.assigned_to is distinct from auth.uid() then
    insert into public.notifications (user_id, org_id, kind, title, body, link)
    values (new.assigned_to, new.org_id, 'lead_assigned', 'Lead assigned to you: ' || new.full_name, new.phone,
      'https://agent.brix4.com/dashboard/leads/' || new.id);
  end if;
  return new;
end;
$$;
drop trigger if exists leads_assigned_notify on public.leads;
create trigger leads_assigned_notify
after update of assigned_to on public.leads
for each row execute function public.notify_lead_assigned();

-- ---------------------------------------------------------------------------
-- Deals: the table and policies exist (schema v2). Telecallers can see deals on their own leads only.
-- ---------------------------------------------------------------------------

create index if not exists deals_org_created_idx on public.deals (org_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Rentals: a let property with tenant, rent, deposit and agreement dates. Reminders before the agreement ends.
-- ---------------------------------------------------------------------------

create table public.rentals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid,
  lead_id uuid,                              -- the tenant, when they came in as a lead
  tenant_name text not null check (length(tenant_name) between 1 and 120),
  tenant_phone text check (length(tenant_phone) <= 20),
  landlord_name text check (length(landlord_name) <= 120),
  landlord_phone text check (length(landlord_phone) <= 20),
  monthly_rent numeric(12, 2) not null check (monthly_rent > 0),
  deposit numeric(14, 2) check (deposit >= 0),
  maintenance numeric(12, 2) check (maintenance >= 0),
  rent_due_day smallint check (rent_due_day between 1 and 31),
  start_date date not null,
  end_date date not null,
  commission_amount numeric(12, 2) check (commission_amount >= 0),
  commission_received boolean not null default false,
  status text not null default 'active' check (status in ('active', 'renewed', 'ended')),
  notes text check (length(notes) <= 2000),
  reminded_30_at timestamptz,
  reminded_7_at timestamptz,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date > start_date),
  foreign key (property_id, org_id) references public.properties (id, org_id) on delete set null (property_id),
  foreign key (lead_id, org_id) references public.leads (id, org_id) on delete set null (lead_id)
);
create index rentals_org_end_idx on public.rentals (org_id, end_date) where status = 'active';
create trigger rentals_set_updated_at before update on public.rentals for each row execute function public.set_updated_at();

alter table public.rentals enable row level security;
create policy "Members read rentals" on public.rentals for select to authenticated using (public.is_org_member(org_id));
create policy "Members add rentals" on public.rentals for insert to authenticated with check (public.is_org_member(org_id) and created_by = auth.uid());
create policy "Owners, managers and the agent edit rentals" on public.rentals for update to authenticated
  using (public.has_org_role(org_id, array['owner', 'manager']) or (public.is_org_member(org_id) and created_by = auth.uid()))
  with check (public.is_org_member(org_id));
create policy "Owners and managers delete rentals" on public.rentals for delete to authenticated
  using (public.has_org_role(org_id, array['owner', 'manager']));
revoke insert, update on public.rentals from anon, authenticated;
grant select, delete on public.rentals to authenticated;
grant insert (id, org_id, property_id, lead_id, tenant_name, tenant_phone, landlord_name, landlord_phone, monthly_rent, deposit, maintenance,
  rent_due_day, start_date, end_date, commission_amount, commission_received, status, notes) on public.rentals to authenticated;
grant update (property_id, lead_id, tenant_name, tenant_phone, landlord_name, landlord_phone, monthly_rent, deposit, maintenance,
  rent_due_day, start_date, end_date, commission_amount, commission_received, status, notes) on public.rentals to authenticated;

-- Daily: agreements ending in 30 and 7 days get an in-app notification and an email to the agent and the owners/managers.
create or replace function public.queue_rental_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_days int;
  v_title text;
  v_count int := 0;
begin
  for r in
    select * from public.rentals
    where status = 'active' and end_date between current_date and current_date + 30
      and (reminded_30_at is null or (end_date <= current_date + 7 and reminded_7_at is null))
  loop
    v_days := r.end_date - current_date;
    v_title := 'Rent agreement ends in ' || v_days || ' day' || case when v_days = 1 then '' else 's' end || ': ' || r.tenant_name;
    perform public.notify_org(r.org_id, r.created_by, 'rental_renewal', v_title,
      'Ends ' || to_char(r.end_date, 'DD Mon YYYY') || '. Call the tenant and the landlord about renewing.',
      'https://agent.brix4.com/dashboard/rentals/' || r.id);
    insert into public.email_outbox (to_email, subject, html, kind)
    select distinct u.email, v_title,
      public.email_layout(
        '<p style="margin:0 0 12px">' || public.html_escape(v_title) || '. Ends on ' || to_char(r.end_date, 'DD Mon YYYY') || '.</p>'
        || '<a href="https://agent.brix4.com/dashboard/rentals/' || r.id || '" style="display:inline-block;background:#1d3a8a;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">Open the rental</a>',
        'You get this because you manage rentals for this agency on Brix4.'
      ),
      'rental_renewal'
    from public.organization_members m join auth.users u on u.id = m.user_id
    where m.org_id = r.org_id and (m.role in ('owner', 'manager') or m.user_id = r.created_by) and u.email is not null;
    update public.rentals set
      reminded_30_at = coalesce(reminded_30_at, now()),
      reminded_7_at = case when r.end_date <= current_date + 7 then now() else reminded_7_at end
    where id = r.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.queue_rental_reminders() from public, anon, authenticated;

alter table public.email_outbox drop constraint if exists email_outbox_kind_check;
alter table public.email_outbox add constraint email_outbox_kind_check check (kind in ('new_enquiry', 'search_alert', 'rental_renewal', 'chat_reply'));

-- ---------------------------------------------------------------------------
-- Book a site visit from brix4.com: a lead plus a scheduled visit the agent sees in Site visits.
-- ---------------------------------------------------------------------------

alter table public.buyer_enquiries add column if not exists visit_at timestamptz;

create or replace function public.book_portal_visit(
  p_property_id uuid,
  p_name text,
  p_phone text,
  p_when timestamptz,
  p_message text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_kind text;
  v_title text;
  v_lead uuid;
  v_assignee uuid;
  v_ist text;
begin
  select p.org_id, p.title, o.kind into v_org, v_title, v_kind
  from public.properties p join public.organizations o on o.id = p.org_id
  where p.id = p_property_id and p.is_public and p.status = 'available';
  if v_org is null or not public.org_is_live(v_org) then
    raise exception 'This listing is no longer available';
  end if;
  if v_kind = 'owner' and auth.uid() is null then
    raise exception 'Sign in to book a visit with the owner' using errcode = '42501';
  end if;
  if p_when is null or p_when < now() + interval '1 hour' or p_when > now() + interval '60 days' then
    raise exception 'Pick a time from later today up to 60 days ahead';
  end if;
  if extract(hour from p_when at time zone 'Asia/Kolkata') not between 8 and 19 then
    raise exception 'Pick a time between 8 am and 8 pm';
  end if;
  v_ist := to_char(p_when at time zone 'Asia/Kolkata', 'DD Mon, HH12:MI AM');

  v_lead := public.record_outside_lead(v_org, p_name, p_phone, null,
    'Site visit requested for ' || v_ist || coalesce('. ' || nullif(btrim(coalesce(p_message, '')), ''), ''),
    p_property_id, 'website', 'Brix4 visit booking');
  select l.assigned_to into v_assignee from public.leads l where l.id = v_lead;

  insert into public.visits (org_id, lead_id, property_id, scheduled_for, status, notes, assigned_to, created_by)
  values (v_org, v_lead, p_property_id, p_when, 'scheduled', 'Booked by the buyer on brix4.com', v_assignee, null);
  update public.leads set status = 'visit_scheduled', next_follow_up_at = least(coalesce(next_follow_up_at, p_when), p_when)
  where id = v_lead and status in ('new', 'contacted', 'follow_up');

  perform public.notify_org(v_org, v_assignee, 'visit_booked', 'Site visit booked: ' || btrim(p_name), v_ist || ' · ' || v_title,
    public.org_link(v_org, '/dashboard/visits'));

  if auth.uid() is not null then
    insert into public.buyer_enquiries (user_id, property_id, title, agency_name, agency_phone, agency_whatsapp, message, visit_at)
    select auth.uid(), p_property_id, v_title, o.name, o.phone, coalesce(o.whatsapp_number, o.phone),
      nullif(left(btrim(coalesce(p_message, '')), 2000), ''), p_when
    from public.organizations o where o.id = v_org;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Chat between a signed-in buyer and the agency (or private owner) about a listing.
-- ---------------------------------------------------------------------------

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid references public.properties(id) on delete set null,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  title text not null,
  buyer_name text not null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  buyer_read_at timestamptz not null default now(),
  agency_read_at timestamptz,
  unique (org_id, buyer_id, property_id)
);
create index conversations_org_idx on public.conversations (org_id, last_message_at desc);
create index conversations_buyer_idx on public.conversations (buyer_id, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  from_buyer boolean not null,
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);

-- The agency side: owners and managers, or whoever can see the lead.
create or replace function public.can_access_conversation(p_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation
      and (
        c.buyer_id = auth.uid()
        or public.has_org_role(c.org_id, array['owner', 'manager'])
        or (c.lead_id is not null and public.can_access_lead(c.lead_id))
      )
  );
$$;

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
create policy "Buyer and agency read conversations" on public.conversations for select to authenticated using (public.can_access_conversation(id));
create policy "Buyer and agency read messages" on public.messages for select to authenticated using (public.can_access_conversation(conversation_id));
revoke insert, update, delete on public.conversations, public.messages from anon, authenticated;
grant select on public.conversations, public.messages to authenticated;

-- Buyer starts (or continues) a chat about a listing. Creates or updates the lead like an enquiry.
create or replace function public.start_chat(p_property_id uuid, p_name text, p_phone text, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_title text;
  v_conv uuid;
  v_lead uuid;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_uid is null then
    raise exception 'Sign in to chat' using errcode = '42501';
  end if;
  if length(v_body) < 1 or length(v_body) > 2000 then
    raise exception 'Write a message';
  end if;
  select p.org_id, p.title into v_org, v_title
  from public.properties p where p.id = p_property_id and p.is_public and p.status = 'available';
  if v_org is null or not public.org_is_live(v_org) then
    raise exception 'This listing is no longer available';
  end if;
  if exists (select 1 from public.organization_members m where m.org_id = v_org and m.user_id = v_uid) then
    raise exception 'This is your own listing';
  end if;

  select c.id into v_conv from public.conversations c where c.org_id = v_org and c.buyer_id = v_uid and c.property_id = p_property_id;
  if v_conv is null then
    v_lead := public.record_outside_lead(v_org, p_name, p_phone, (select u.email from auth.users u where u.id = v_uid), v_body,
      p_property_id, 'website', 'Brix4 chat');
    insert into public.conversations (org_id, property_id, buyer_id, lead_id, title, buyer_name)
    values (v_org, p_property_id, v_uid, v_lead, v_title, left(btrim(p_name), 120))
    returning id into v_conv;
    insert into public.messages (conversation_id, sender_id, from_buyer, body) values (v_conv, v_uid, true, v_body);
    -- record_outside_lead's note already notified and emailed the agency.
  else
    perform public.send_chat_message(v_conv, v_body);
  end if;
  return v_conv;
end;
$$;

create or replace function public.send_chat_message(p_conversation uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  c public.conversations;
  v_from_buyer boolean;
  v_body text := btrim(coalesce(p_body, ''));
  v_assignee uuid;
  v_agency text;
  v_email text;
begin
  select * into c from public.conversations where id = p_conversation;
  if c.id is null or v_uid is null or not public.can_access_conversation(c.id) then
    raise exception 'Conversation not found' using errcode = '42501';
  end if;
  if length(v_body) < 1 or length(v_body) > 2000 then
    raise exception 'Write a message';
  end if;
  v_from_buyer := c.buyer_id = v_uid;
  insert into public.messages (conversation_id, sender_id, from_buyer, body) values (c.id, v_uid, v_from_buyer, v_body);

  if v_from_buyer then
    update public.conversations set last_message_at = now(), buyer_read_at = now() where id = c.id;
    select l.assigned_to into v_assignee from public.leads l where l.id = c.lead_id;
    perform public.notify_org(c.org_id, v_assignee, 'message', 'Message from ' || c.buyer_name, left(v_body, 300),
      public.org_link(c.org_id, '/dashboard/messages/' || c.id));
  else
    -- Email the buyer only for the first reply they haven't seen, not for every message.
    select o.name into v_agency from public.organizations o where o.id = c.org_id;
    insert into public.notifications (user_id, kind, title, body, link)
    values (c.buyer_id, 'message', 'Reply from ' || v_agency, left(v_body, 300), 'https://brix4.com/account/messages/' || c.id);
    if not exists (select 1 from public.messages m where m.conversation_id = c.id and not m.from_buyer and m.created_at > c.buyer_read_at and m.created_at < now()) then
      select u.email into v_email from auth.users u where u.id = c.buyer_id;
      if v_email is not null then
        insert into public.email_outbox (to_email, subject, html, kind)
        values (v_email, v_agency || ' replied about ' || c.title,
          public.email_layout(
            '<p style="margin:0 0 8px"><b>' || public.html_escape(v_agency) || '</b> replied about ' || public.html_escape(c.title) || ':</p>'
            || '<p style="margin:0 0 16px;color:#334155">' || public.html_escape(left(v_body, 600)) || '</p>'
            || '<a href="https://brix4.com/account/messages/' || c.id || '" style="display:inline-block;background:#1d3a8a;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">Reply on Brix4</a>',
            'You get this because you messaged about a listing on brix4.com.'
          ),
          'chat_reply');
      end if;
    end if;
    update public.conversations set last_message_at = now(), agency_read_at = now() where id = c.id;
  end if;
end;
$$;

create or replace function public.mark_conversation_read(p_conversation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.conversations;
begin
  select * into c from public.conversations where id = p_conversation;
  if c.id is null or not public.can_access_conversation(c.id) then
    return;
  end if;
  if c.buyer_id = auth.uid() then
    update public.conversations set buyer_read_at = now() where id = c.id;
  else
    update public.conversations set agency_read_at = now() where id = c.id;
  end if;
  update public.notifications set read_at = now()
  where user_id = auth.uid() and kind = 'message' and read_at is null and link like '%/messages/' || c.id;
end;
$$;

-- Schedules (Supabase only).
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'brix4-rental-reminders';
  perform cron.schedule('brix4-rental-reminders', '0 3 * * *', 'select public.queue_rental_reminders()');
exception when others then
  raise notice 'Schedule not created: %', sqlerrm;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

do $$
declare f text;
begin
  revoke all on function public.book_portal_visit(uuid, text, text, timestamptz, text) from public;
  grant execute on function public.book_portal_visit(uuid, text, text, timestamptz, text) to anon, authenticated;
  foreach f in array array[
    'start_chat(uuid, text, text, text)', 'send_chat_message(uuid, text)', 'mark_conversation_read(uuid)', 'can_access_conversation(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
