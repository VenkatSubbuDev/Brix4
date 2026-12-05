-- Brix4 schema v2
--
-- What this does:
--   * Organizations (agencies) and members with roles: owner / manager / telecaller / field_agent.
--     All business data is scoped by org_id, and RLS checks org membership instead of auth.uid() = partner_id.
--   * Owners and managers see every lead in the org. Telecallers and field agents see leads assigned to them
--     or created by them, and the visits, requirements, interactions and deals of those leads.
--   * Leads v2: pipeline status, lost reason, assignment, next follow-up, phone normalised to +91 and unique per org.
--   * New tables: lead_interactions, requirements, deals, property_private (owner contact + commission, never public).
--   * Signing up creates a profile, an organization and an owner membership automatically.
--   * Private `documents` storage bucket. Files in both buckets live under "<org_id>/...".
--
-- Runs on top of 20260504000000_initial_schema.sql. Existing v1 rows are kept: every user gets an organization,
-- and their rows are moved into it.

-- ---------------------------------------------------------------------------
-- Utility functions
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Normalise an Indian phone number to +91XXXXXXXXXX so the same number always matches.
--   "98450 12345", "+91-98450-12345", "098450 12345", "0091 9845012345" -> "+919845012345"
--   Landlines with STD code ("080 4123 4567") -> "+918041234567"
-- Anything else is kept as digits (with "+" if it was written with one).
create or replace function public.normalize_in_phone(raw text)
returns text
language plpgsql
immutable
as $$
declare
  digits text;
begin
  if raw is null then
    return null;
  end if;

  digits := regexp_replace(raw, '\D', '', 'g');
  if digits = '' then
    return null;
  end if;

  if left(digits, 2) = '00' then
    digits := substr(digits, 3);
  end if;

  if length(digits) = 10 and left(digits, 1) between '6' and '9' then
    return '+91' || digits;
  elsif length(digits) = 11 and left(digits, 1) = '0' then
    return '+91' || substr(digits, 2);
  elsif length(digits) = 12 and left(digits, 2) = '91' then
    return '+' || digits;
  elsif left(btrim(raw), 1) = '+' or left(regexp_replace(raw, '\s', '', 'g'), 2) = '00' then
    return '+' || digits;
  end if;

  return digits;
end;
$$;

-- ---------------------------------------------------------------------------
-- Organizations and members
-- ---------------------------------------------------------------------------

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  slug text unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'), -- for the public microsite /b/[slug]
  city text,
  phone text,
  whatsapp_number text,
  rera_agent_number text,
  logo_url text,
  plan text not null default 'pilot' check (plan in ('pilot', 'basic', 'pro', 'enterprise')),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger organizations_set_updated_at
before update on public.organizations
for each row execute function public.set_updated_at();

create table public.organization_members (
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'telecaller', 'field_agent')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create index organization_members_user_id_idx on public.organization_members (user_id);

alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;

-- ---------------------------------------------------------------------------
-- RLS helpers. SECURITY DEFINER so they can read organization_members without
-- recursing into its own policies.
-- ---------------------------------------------------------------------------

create or replace function public.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members m
    where m.org_id = p_org_id and m.user_id = auth.uid()
  );
$$;

create or replace function public.has_org_role(p_org_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members m
    where m.org_id = p_org_id and m.user_id = auth.uid() and m.role = any (p_roles)
  );
$$;

create or replace function public.shares_org_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members mine
    join public.organization_members theirs on theirs.org_id = mine.org_id
    where mine.user_id = auth.uid() and theirs.user_id = p_user_id
  );
$$;

-- True when the path's first folder is an org the current user belongs to ("<org_id>/file.pdf").
create or replace function public.can_access_org_path(p_path text, p_roles text[] default null)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  folder text := split_part(p_path, '/', 1);
begin
  if folder !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  if p_roles is null then
    return public.is_org_member(folder::uuid);
  end if;
  return public.has_org_role(folder::uuid, p_roles);
end;
$$;

-- The creator of an organization becomes its owner.
create or replace function public.add_org_creator_as_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.created_by is not null then
    insert into public.organization_members (org_id, user_id, role)
    values (new.id, new.created_by, 'owner')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger organizations_add_owner
after insert on public.organizations
for each row execute function public.add_org_creator_as_owner();

-- Every organization must keep at least one owner.
create or replace function public.prevent_removing_last_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner' or new.org_id <> old.org_id)
     and exists (select 1 from public.organizations o where o.id = old.org_id) -- skip when the org itself is being deleted
     and not exists (
       select 1 from public.organization_members m
       where m.org_id = old.org_id and m.role = 'owner' and m.user_id <> old.user_id
     ) then
    raise exception 'An organization must have at least one owner';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger organization_members_keep_owner
before update or delete on public.organization_members
for each row execute function public.prevent_removing_last_owner();

-- ---------------------------------------------------------------------------
-- Profiles, default organization, signup trigger
-- ---------------------------------------------------------------------------

create or replace function public.create_default_org(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  u record;
  org_name text;
  new_org_id uuid;
begin
  select id, email, coalesce(raw_user_meta_data, '{}'::jsonb) as meta into u from auth.users where id = p_user_id;

  org_name := coalesce(
    nullif(btrim(u.meta ->> 'company_name'), ''),
    nullif(btrim(u.meta ->> 'full_name'), ''),
    nullif(btrim(u.meta ->> 'name'), ''),
    nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
    'My agency'
  );

  insert into public.organizations (name, created_by)
  values (org_name, p_user_id)
  returning id into new_org_id;

  return new_org_id;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, full_name, company_name)
  values (
    new.id,
    coalesce(nullif(btrim(meta ->> 'full_name'), ''), nullif(btrim(meta ->> 'name'), '')),
    nullif(btrim(meta ->> 'company_name'), '')
  )
  on conflict (id) do nothing;

  -- Team members joining an existing agency will need an invite flow that skips this (plan step 5).
  perform public.create_default_org(new.id);
  return new;
end;
$$;

-- Backfill: users who signed up under v1 had no profile and no organization.
insert into public.profiles (id, full_name, company_name)
select
  u.id,
  coalesce(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), nullif(btrim(u.raw_user_meta_data ->> 'name'), '')),
  nullif(btrim(u.raw_user_meta_data ->> 'company_name'), '')
from auth.users u
on conflict (id) do nothing;

do $$
declare
  p record;
begin
  for p in
    select pr.id from public.profiles pr
    where not exists (select 1 from public.organization_members m where m.user_id = pr.id)
  loop
    perform public.create_default_org(p.id);
  end loop;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Team members can see each other's names.
create policy "Profiles visible to teammates"
on public.profiles
for select
to authenticated
using (public.shares_org_with(id));

-- ---------------------------------------------------------------------------
-- Move v1 tables from partner_id to org_id
-- ---------------------------------------------------------------------------

-- Owner org of a v1 partner (exactly one exists after the backfill above).
create function pg_temp.owner_org(p_user_id uuid)
returns uuid
language sql
as $$
  select org_id from public.organization_members
  where user_id = p_user_id and role = 'owner'
  order by created_at
  limit 1;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['properties', 'leads', 'visits', 'campaigns'] loop
    execute format('alter table public.%I add column org_id uuid references public.organizations(id) on delete cascade', t);
    execute format('update public.%I set org_id = pg_temp.owner_org(partner_id)', t);
    execute format('alter table public.%I alter column org_id set not null', t);
    execute format('drop policy if exists "Partners manage own %s" on public.%I', t, t);

    -- partner_id becomes created_by. Deleting a user no longer deletes the agency's data.
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_partner_id_fkey');
    execute format('alter table public.%I rename column partner_id to created_by', t);
    execute format('alter table public.%I alter column created_by drop not null', t);
    execute format('alter table public.%I alter column created_by set default auth.uid()', t);
    execute format(
      'alter table public.%I add constraint %I foreign key (created_by) references auth.users(id) on delete set null',
      t, t || '_created_by_fkey'
    );
    execute format('create index %I on public.%I (org_id)', t || '_org_id_idx', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Properties
-- ---------------------------------------------------------------------------

update public.properties set listing_kind = 'sale' where listing_kind not in ('sale', 'rent');
update public.properties set status = 'draft'
where status not in ('draft', 'available', 'token_received', 'under_negotiation', 'sold', 'rented', 'withdrawn');

alter table public.properties
  add constraint properties_listing_kind_check check (listing_kind in ('sale', 'rent')),
  add constraint properties_status_check check (
    status in ('draft', 'available', 'token_received', 'under_negotiation', 'sold', 'rented', 'withdrawn')
  ),
  -- v1 allowed free text here, so existing rows are not re-checked
  add constraint properties_property_type_check check (
    property_type in (
      'apartment', 'villa', 'independent_house', 'plot', 'commercial_office', 'commercial_shop',
      'warehouse', 'agricultural_land', 'pg_hostel'
    )
  ) not valid,
  add column market text check (market in ('resale', 'new_project')),
  add column project_name text,
  add column tower text,
  add column floor_number integer,
  add column unit_number text,
  add column facing text check (facing in ('n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw')),
  add column furnishing text check (furnishing in ('unfurnished', 'semi_furnished', 'fully_furnished')),
  add column possession text check (possession in ('ready', 'under_construction')),
  add column possession_date date,
  add column rera_number text,
  add column slug text unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  add column is_public boolean not null default false, -- shown on /explore and the broker microsite
  add column updated_at timestamptz not null default now(),
  add constraint properties_id_org_key unique (id, org_id);

comment on column public.properties.price is 'Sale price, or monthly rent when listing_kind = rent';

create trigger properties_set_updated_at
before update on public.properties
for each row execute function public.set_updated_at();

create index properties_public_idx on public.properties (city, locality) where is_public and status = 'available';

-- Owner contact and commission are never public, so they live outside `properties`.
create table public.property_private (
  property_id uuid primary key,
  org_id uuid not null,
  owner_name text,
  owner_phone text,
  owner_notes text,
  commission_pct numeric(5, 2) check (commission_pct between 0 and 100),
  updated_at timestamptz not null default now(),
  foreign key (property_id, org_id) references public.properties (id, org_id) on delete cascade
);

create trigger property_private_set_updated_at
before update on public.property_private
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Leads
-- ---------------------------------------------------------------------------

update public.leads set status = case lower(replace(replace(status, ' ', '_'), '-', '_'))
  when 'new' then 'new'
  when 'contacted' then 'contacted'
  when 'follow_up' then 'follow_up'
  when 'followup' then 'follow_up'
  when 'visit_scheduled' then 'visit_scheduled'
  when 'site_visit' then 'visit_scheduled'
  when 'negotiation' then 'negotiation'
  when 'won' then 'won'
  when 'closed_won' then 'won'
  when 'lost' then 'lost'
  when 'closed_lost' then 'lost'
  else 'new'
end;

alter table public.leads
  add column assigned_to uuid references auth.users(id) on delete set null,
  add column phone_normalized text generated always as (public.normalize_in_phone(phone)) stored,
  add column lost_reason text,
  add column next_follow_up_at timestamptz,
  add column last_contacted_at timestamptz,
  add column updated_at timestamptz not null default now(),
  add constraint leads_status_check check (
    status in ('new', 'contacted', 'follow_up', 'visit_scheduled', 'negotiation', 'won', 'lost')
  ),
  -- v1 rows marked lost have no reason, so existing rows are not re-checked
  add constraint leads_lost_reason_check check (status <> 'lost' or nullif(btrim(lost_reason), '') is not null) not valid,
  add constraint leads_source_check check (
    source in (
      '99acres', 'magicbricks', 'housing', 'nobroker', 'facebook', 'instagram', 'google', 'website',
      'walk_in', 'referral', 'whatsapp', 'other'
    )
  ) not valid,
  add constraint leads_id_org_key unique (id, org_id);

comment on column public.leads.budget is 'v1 field. Use requirements.budget_min / budget_max instead.';

-- Same phone number can only be one lead per organization. This is the duplicate check for CSV import.
create unique index leads_org_phone_key on public.leads (org_id, phone_normalized) where phone_normalized is not null;
create index leads_follow_up_idx on public.leads (org_id, next_follow_up_at) where status not in ('won', 'lost');
create index leads_org_status_idx on public.leads (org_id, status);
create index leads_assigned_to_idx on public.leads (assigned_to);

-- A lead's property must belong to the same organization.
alter table public.leads drop constraint if exists leads_property_id_fkey;
alter table public.leads
  add constraint leads_property_id_fkey foreign key (property_id, org_id)
  references public.properties (id, org_id) on delete set null (property_id);

create trigger leads_set_updated_at
before update on public.leads
for each row execute function public.set_updated_at();

-- Who can see a lead: owners and managers see all; others see leads assigned to them or created by them.
create or replace function public.can_access_lead(p_lead_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.leads l
    where l.id = p_lead_id
      and (
        public.has_org_role(l.org_id, array['owner', 'manager'])
        or (public.is_org_member(l.org_id) and (l.assigned_to = auth.uid() or l.created_by = auth.uid()))
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Lead interactions (calls, WhatsApp, visits, notes). Append-only activity log.
-- ---------------------------------------------------------------------------

create table public.lead_interactions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  lead_id uuid not null,
  kind text not null check (kind in ('call', 'whatsapp', 'sms', 'email', 'visit', 'note', 'status_change')),
  outcome text check (
    outcome in ('connected', 'no_answer', 'busy', 'switched_off', 'wrong_number', 'not_interested', 'call_back_later')
  ),
  note text,
  next_follow_up_at timestamptz, -- when set, also updates leads.next_follow_up_at
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (lead_id, org_id) references public.leads (id, org_id) on delete cascade
);

create index lead_interactions_lead_idx on public.lead_interactions (lead_id, created_at desc);
create index lead_interactions_org_idx on public.lead_interactions (org_id);

-- Logging a call or WhatsApp updates the lead's last contact, and the follow-up date if one was set.
create or replace function public.apply_interaction_to_lead()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.leads
  set
    last_contacted_at = case
      when new.kind in ('call', 'whatsapp', 'sms', 'email', 'visit') then greatest(coalesce(last_contacted_at, new.created_at), new.created_at)
      else last_contacted_at
    end,
    next_follow_up_at = coalesce(new.next_follow_up_at, next_follow_up_at)
  where id = new.lead_id;
  return new;
end;
$$;

create trigger lead_interactions_apply
after insert on public.lead_interactions
for each row execute function public.apply_interaction_to_lead();

-- ---------------------------------------------------------------------------
-- Buyer / tenant requirements
-- ---------------------------------------------------------------------------

create table public.requirements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  lead_id uuid not null,
  intent text not null default 'buy' check (intent in ('buy', 'rent')),
  property_types text[] not null default '{}',
  bhk_min smallint check (bhk_min >= 0),
  bhk_max smallint check (bhk_max >= 0),
  budget_min numeric(14, 2) check (budget_min >= 0),
  budget_max numeric(14, 2) check (budget_max >= 0),
  localities text[] not null default '{}',
  possession text not null default 'any' check (possession in ('ready', 'under_construction', 'any')),
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (bhk_min is null or bhk_max is null or bhk_min <= bhk_max),
  check (budget_min is null or budget_max is null or budget_min <= budget_max),
  foreign key (lead_id, org_id) references public.leads (id, org_id) on delete cascade
);

create index requirements_lead_idx on public.requirements (lead_id);
create index requirements_org_active_idx on public.requirements (org_id) where is_active;

create trigger requirements_set_updated_at
before update on public.requirements
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Site visits
-- ---------------------------------------------------------------------------

update public.visits set status = 'scheduled' where status not in ('scheduled', 'completed', 'cancelled', 'no_show');

alter table public.visits
  add column assigned_to uuid references auth.users(id) on delete set null,
  add column feedback text check (feedback in ('liked', 'not_liked', 'maybe')),
  add column feedback_reason text,
  add constraint visits_status_check check (status in ('scheduled', 'completed', 'cancelled', 'no_show'));

alter table public.visits drop constraint if exists visits_lead_id_fkey;
alter table public.visits drop constraint if exists visits_property_id_fkey;
alter table public.visits
  add constraint visits_lead_id_fkey foreign key (lead_id, org_id)
    references public.leads (id, org_id) on delete cascade,
  add constraint visits_property_id_fkey foreign key (property_id, org_id)
    references public.properties (id, org_id) on delete cascade;

create index visits_org_scheduled_idx on public.visits (org_id, scheduled_for);
create index visits_lead_idx on public.visits (lead_id);

-- ---------------------------------------------------------------------------
-- Deals and commission
-- ---------------------------------------------------------------------------

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  lead_id uuid,
  property_id uuid,
  status text not null default 'token_received'
    check (status in ('token_received', 'agreement_signed', 'registered', 'cancelled')),
  deal_value numeric(14, 2) check (deal_value >= 0),
  token_amount numeric(14, 2) check (token_amount >= 0),
  token_date date,
  agreement_date date,
  registration_date date,
  commission_pct numeric(5, 2) check (commission_pct between 0 and 100),
  commission_amount numeric(14, 2) check (commission_amount >= 0),
  co_broker_name text,
  co_broker_share_pct numeric(5, 2) check (co_broker_share_pct between 0 and 100),
  commission_received numeric(14, 2) not null default 0 check (commission_received >= 0),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'partial', 'received')),
  notes text,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (lead_id, org_id) references public.leads (id, org_id) on delete set null (lead_id),
  foreign key (property_id, org_id) references public.properties (id, org_id) on delete set null (property_id)
);

create index deals_org_idx on public.deals (org_id, status);
create index deals_lead_idx on public.deals (lead_id);

create trigger deals_set_updated_at
before update on public.deals
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Campaigns: v1 used free-text channel and status
-- ---------------------------------------------------------------------------

alter table public.campaigns drop constraint if exists campaigns_property_id_fkey;
alter table public.campaigns
  add constraint campaigns_property_id_fkey foreign key (property_id, org_id)
  references public.properties (id, org_id) on delete set null (property_id);

-- ---------------------------------------------------------------------------
-- Row level security policies
-- ---------------------------------------------------------------------------

alter table public.property_private enable row level security;
alter table public.lead_interactions enable row level security;
alter table public.requirements enable row level security;
alter table public.deals enable row level security;

-- organizations
create policy "Members read their organizations" on public.organizations
for select to authenticated using (public.is_org_member(id));

create policy "Users create organizations they own" on public.organizations
for insert to authenticated with check (created_by = auth.uid());

create policy "Owners update their organization" on public.organizations
for update to authenticated
using (public.has_org_role(id, array['owner']))
with check (public.has_org_role(id, array['owner']));

-- organization_members
create policy "Members see their team" on public.organization_members
for select to authenticated using (public.is_org_member(org_id));

create policy "Owners add members" on public.organization_members
for insert to authenticated with check (public.has_org_role(org_id, array['owner']));

create policy "Owners change roles" on public.organization_members
for update to authenticated
using (public.has_org_role(org_id, array['owner']))
with check (public.has_org_role(org_id, array['owner']));

create policy "Owners remove members, members can leave" on public.organization_members
for delete to authenticated
using (public.has_org_role(org_id, array['owner']) or user_id = auth.uid());

-- properties
create policy "Members read properties" on public.properties
for select to authenticated using (public.is_org_member(org_id));

create policy "Anyone reads public listings" on public.properties
for select to anon, authenticated using (is_public and status = 'available');

create policy "Members add properties" on public.properties
for insert to authenticated with check (public.is_org_member(org_id));

create policy "Members edit properties" on public.properties
for update to authenticated
using (public.is_org_member(org_id))
with check (public.is_org_member(org_id));

create policy "Owners and managers delete properties" on public.properties
for delete to authenticated using (public.has_org_role(org_id, array['owner', 'manager']));

-- property_private
create policy "Members manage owner details" on public.property_private
for all to authenticated
using (public.is_org_member(org_id))
with check (public.is_org_member(org_id));

-- leads
create policy "Members read leads they can access" on public.leads
for select to authenticated
using (
  public.has_org_role(org_id, array['owner', 'manager'])
  or (public.is_org_member(org_id) and (assigned_to = auth.uid() or created_by = auth.uid()))
);

create policy "Members add leads" on public.leads
for insert to authenticated
with check (public.is_org_member(org_id) and created_by = auth.uid());

create policy "Members edit leads they can access" on public.leads
for update to authenticated
using (
  public.has_org_role(org_id, array['owner', 'manager'])
  or (public.is_org_member(org_id) and (assigned_to = auth.uid() or created_by = auth.uid()))
)
with check (public.is_org_member(org_id));

create policy "Owners and managers delete leads" on public.leads
for delete to authenticated using (public.has_org_role(org_id, array['owner', 'manager']));

-- lead_interactions (no update policy: the log is append-only)
create policy "Read interactions of accessible leads" on public.lead_interactions
for select to authenticated using (public.can_access_lead(lead_id));

create policy "Log interactions on accessible leads" on public.lead_interactions
for insert to authenticated
with check (public.can_access_lead(lead_id) and created_by = auth.uid());

create policy "Owners and managers delete interactions" on public.lead_interactions
for delete to authenticated using (public.has_org_role(org_id, array['owner', 'manager']));

-- requirements
create policy "Manage requirements of accessible leads" on public.requirements
for all to authenticated
using (public.can_access_lead(lead_id))
with check (public.can_access_lead(lead_id));

-- visits
create policy "Read visits" on public.visits
for select to authenticated
using (
  public.has_org_role(org_id, array['owner', 'manager'])
  or (public.is_org_member(org_id) and (assigned_to = auth.uid() or created_by = auth.uid()))
  or (lead_id is not null and public.can_access_lead(lead_id))
);

create policy "Schedule visits" on public.visits
for insert to authenticated
with check (public.is_org_member(org_id) and (lead_id is null or public.can_access_lead(lead_id)));

create policy "Edit visits" on public.visits
for update to authenticated
using (
  public.has_org_role(org_id, array['owner', 'manager'])
  or (public.is_org_member(org_id) and (assigned_to = auth.uid() or created_by = auth.uid()))
  or (lead_id is not null and public.can_access_lead(lead_id))
)
with check (public.is_org_member(org_id));

create policy "Owners and managers delete visits" on public.visits
for delete to authenticated using (public.has_org_role(org_id, array['owner', 'manager']));

-- deals
create policy "Read deals" on public.deals
for select to authenticated
using (
  public.has_org_role(org_id, array['owner', 'manager'])
  or (lead_id is not null and public.can_access_lead(lead_id))
);

create policy "Add deals" on public.deals
for insert to authenticated
with check (
  public.has_org_role(org_id, array['owner', 'manager'])
  or (public.is_org_member(org_id) and lead_id is not null and public.can_access_lead(lead_id))
);

create policy "Edit deals" on public.deals
for update to authenticated
using (
  public.has_org_role(org_id, array['owner', 'manager'])
  or (lead_id is not null and public.can_access_lead(lead_id))
)
with check (public.is_org_member(org_id));

create policy "Owners and managers delete deals" on public.deals
for delete to authenticated using (public.has_org_role(org_id, array['owner', 'manager']));

-- campaigns
create policy "Members read campaigns" on public.campaigns
for select to authenticated using (public.is_org_member(org_id));

create policy "Owners and managers manage campaigns" on public.campaigns
for all to authenticated
using (public.has_org_role(org_id, array['owner', 'manager']))
with check (public.has_org_role(org_id, array['owner', 'manager']));

-- ---------------------------------------------------------------------------
-- Column privileges: owners can edit their agency details but not the plan.
-- The plan changes only through billing (service role).
-- ---------------------------------------------------------------------------

revoke update on public.organizations from anon, authenticated;
grant update (name, slug, city, phone, whatsapp_number, rera_agent_number, logo_url)
  on public.organizations to authenticated;

-- ---------------------------------------------------------------------------
-- Storage. Paths are "<org_id>/<anything>".
--   property-media: public read (photos), members of the org upload and delete.
--   documents: private. Members read and upload; owners and managers delete. Serve with signed URLs.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do update set public = false;

create policy "Members upload property media" on storage.objects
for insert to authenticated
with check (bucket_id = 'property-media' and public.can_access_org_path(name));

create policy "Members replace property media" on storage.objects
for update to authenticated
using (bucket_id = 'property-media' and public.can_access_org_path(name))
with check (bucket_id = 'property-media' and public.can_access_org_path(name));

create policy "Members delete property media" on storage.objects
for delete to authenticated
using (bucket_id = 'property-media' and public.can_access_org_path(name));

create policy "Members read documents" on storage.objects
for select to authenticated
using (bucket_id = 'documents' and public.can_access_org_path(name));

create policy "Members upload documents" on storage.objects
for insert to authenticated
with check (bucket_id = 'documents' and public.can_access_org_path(name));

create policy "Owners and managers delete documents" on storage.objects
for delete to authenticated
using (bucket_id = 'documents' and public.can_access_org_path(name, array['owner', 'manager']));
