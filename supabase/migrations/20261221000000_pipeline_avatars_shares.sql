-- 21 Dec 2026: lead pipeline (Qualified stage, qualification checklist and score), profile photos,
-- and the listing on WhatsApp shares. Design notes: docs/lead-pipeline.md.

-- ---------------------------------------------------------------------------
-- Pipeline: Qualified stage + checklist + score
-- ---------------------------------------------------------------------------

alter table public.leads drop constraint if exists leads_status_check;
alter table public.leads add constraint leads_status_check check (
  status in ('new', 'contacted', 'qualified', 'follow_up', 'visit_scheduled', 'negotiation', 'won', 'lost')
);

alter table public.leads
  add column budget_confirmed boolean not null default false,
  add column location_confirmed boolean not null default false,
  add column funds_ready boolean not null default false,
  add column timeline text check (timeline in ('immediate', 'within_3_months', 'within_6_months', 'later')),
  add column intent_level text check (intent_level in ('high', 'medium', 'low'));

-- 0-100. Weights are documented in docs/lead-pipeline.md; keep src/lib/leads/constants.ts (leadScore) in step.
alter table public.leads add column lead_score smallint generated always as (
  (case when budget_confirmed then 25 else 0 end)
  + (case when location_confirmed then 20 else 0 end)
  + (case timeline when 'immediate' then 25 when 'within_3_months' then 15 when 'within_6_months' then 5 else 0 end)
  + (case intent_level when 'high' then 20 when 'medium' then 10 else 0 end)
  + (case when funds_ready then 10 else 0 end)
) stored;

-- Only qualified leads may be shared outside the agency later.
alter table public.leads add column is_qualified boolean generated always as (
  budget_confirmed and location_confirmed and (
    (case when budget_confirmed then 25 else 0 end)
    + (case when location_confirmed then 20 else 0 end)
    + (case timeline when 'immediate' then 25 when 'within_3_months' then 15 when 'within_6_months' then 5 else 0 end)
    + (case intent_level when 'high' then 20 when 'medium' then 10 else 0 end)
    + (case when funds_ready then 10 else 0 end)
  ) >= 60
) stored;

create index leads_org_qualified_idx on public.leads (org_id, lead_score desc) where status not in ('won', 'lost');

-- A buyer booking a visit on brix4.com also moves a Qualified lead to Visit scheduled.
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
  where id = v_lead and status in ('new', 'contacted', 'qualified', 'follow_up');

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
-- Which listing a WhatsApp share was about (shown on the lead's timeline)
-- ---------------------------------------------------------------------------

alter table public.lead_interactions add column property_id uuid;
alter table public.lead_interactions
  add constraint lead_interactions_property_fkey foreign key (property_id, org_id)
  references public.properties (id, org_id) on delete set null (property_id);

-- ---------------------------------------------------------------------------
-- Profile photos: public bucket "avatars", each user writes only "<their user id>/..."
-- ---------------------------------------------------------------------------

alter table public.profiles add column if not exists avatar_url text check (avatar_url is null or avatar_url ~ '^https://');

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;

create policy "Users read own avatar files" on storage.objects
for select to authenticated
using (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);

create policy "Users upload own avatar" on storage.objects
for insert to authenticated
with check (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);

create policy "Users replace own avatar" on storage.objects
for update to authenticated
using (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text)
with check (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);

create policy "Users delete own avatar" on storage.objects
for delete to authenticated
using (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
