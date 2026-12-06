-- Team invites and performance, and state for listings and agencies.
--
--   * properties.state / organizations.state: picked from the India list in src/lib/india-locations.ts.
--   * org_invites: an owner or manager invites a teammate by email with a role. The invitee opens the link
--     (/join/<token>) signed in with that email and joins the agency. Someone who signs up with an invited
--     email joins that agency straight away instead of getting an empty agency of their own.
--   * team_performance(): per-member counts for owners and managers (calls, follow-ups due, overdue, wins).
--   Site visits use the existing public.visits table (scheduled_for, status, feedback); no schema change.

alter table public.properties add column if not exists state text;
alter table public.organizations add column if not exists state text;

-- ---------------------------------------------------------------------------
-- Invites
-- ---------------------------------------------------------------------------

create table public.org_invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email like '%_@_%'),
  role text not null check (role in ('manager', 'telecaller', 'field_agent')),
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  invited_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null
);

-- One open invite per email per agency.
create unique index org_invites_open_idx on public.org_invites (org_id, email) where accepted_at is null;

alter table public.org_invites enable row level security;

create policy "Owners and managers see invites" on public.org_invites
for select to authenticated using (public.has_org_role(org_id, array['owner', 'manager']));

-- Managers can invite telecallers and field agents; only owners can invite managers.
create policy "Owners and managers invite" on public.org_invites
for insert to authenticated
with check (
  accepted_at is null
  and invited_by = auth.uid()
  and (
    public.has_org_role(org_id, array['owner'])
    or (public.has_org_role(org_id, array['manager']) and role in ('telecaller', 'field_agent'))
  )
);

create policy "Owners and managers cancel invites" on public.org_invites
for delete to authenticated using (public.has_org_role(org_id, array['owner', 'manager']) and accepted_at is null);

-- What the invite page shows before accepting. Works signed out, so it reveals only the agency name and role.
create or replace function public.get_invite(p_token text)
returns table (org_name text, role text, email text, accepted boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name, i.role, i.email, i.accepted_at is not null
  from public.org_invites i
  join public.organizations o on o.id = i.org_id
  where i.token = p_token;
$$;

revoke all on function public.get_invite(text) from public;
grant execute on function public.get_invite(text) to anon, authenticated;

-- Joins the signed-in user to the invite's agency. The account's email must match the invite.
create or replace function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.org_invites;
  my_email text;
begin
  if auth.uid() is null then
    raise exception 'Sign in to accept the invite.' using errcode = '28000';
  end if;

  select * into inv from public.org_invites where token = p_token for update;
  if inv.id is null then
    raise exception 'This invite link is not valid.' using errcode = 'P0002';
  end if;

  select lower(email) into my_email from auth.users where id = auth.uid();
  if my_email is distinct from inv.email then
    raise exception 'This invite is for %. Sign in with that email to accept it.', inv.email using errcode = '42501';
  end if;

  if inv.accepted_at is null then
    insert into public.organization_members (org_id, user_id, role)
    values (inv.org_id, auth.uid(), inv.role)
    on conflict (org_id, user_id) do nothing;
    update public.org_invites set accepted_at = now(), accepted_by = auth.uid() where id = inv.id;
  elsif inv.accepted_by is distinct from auth.uid() then
    raise exception 'This invite has already been used.' using errcode = '42501';
  end if;

  return inv.org_id;
end;
$$;

revoke all on function public.accept_invite(text) from public;
grant execute on function public.accept_invite(text) to authenticated;

-- Signing up with an invited email joins that agency instead of creating a new one.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  inv public.org_invites;
begin
  insert into public.profiles (id, full_name, company_name)
  values (
    new.id,
    coalesce(nullif(btrim(meta ->> 'full_name'), ''), nullif(btrim(meta ->> 'name'), '')),
    nullif(btrim(meta ->> 'company_name'), '')
  )
  on conflict (id) do nothing;

  select * into inv
  from public.org_invites
  where email = lower(new.email) and accepted_at is null
  order by created_at desc
  limit 1;

  if inv.id is not null then
    insert into public.organization_members (org_id, user_id, role) values (inv.org_id, new.id, inv.role)
    on conflict (org_id, user_id) do nothing;
    update public.org_invites set accepted_at = now(), accepted_by = new.id where id = inv.id;
  else
    perform public.create_default_org(new.id);
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Team performance (owners and managers)
-- ---------------------------------------------------------------------------

create or replace function public.team_performance(p_org uuid, p_since timestamptz)
returns table (
  user_id uuid,
  full_name text,
  email text,
  role text,
  joined_at timestamptz,
  last_seen_at timestamptz,
  last_city text,
  open_leads bigint,
  overdue bigint,
  due_today bigint,
  calls bigint,
  connected_calls bigint,
  whatsapps bigint,
  visits_done bigint,
  won bigint,
  leads_added bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  if not public.has_org_role(p_org, array['owner', 'manager']) then
    raise exception 'Only owners and managers can see team performance.' using errcode = '42501';
  end if;

  return query
  select
    m.user_id,
    p.full_name,
    u.email::text,
    m.role,
    m.created_at,
    p.last_seen_at,
    p.last_city,
    (select count(*) from public.leads l where l.org_id = p_org and l.assigned_to = m.user_id
       and l.status not in ('won', 'lost')),
    (select count(*) from public.leads l where l.org_id = p_org and l.assigned_to = m.user_id
       and l.status not in ('won', 'lost') and l.next_follow_up_at < day_start),
    (select count(*) from public.leads l where l.org_id = p_org and l.assigned_to = m.user_id
       and l.status not in ('won', 'lost') and l.next_follow_up_at >= day_start and l.next_follow_up_at < day_start + interval '1 day'),
    (select count(*) from public.lead_interactions i where i.org_id = p_org and i.created_by = m.user_id
       and i.kind = 'call' and i.created_at >= p_since),
    (select count(*) from public.lead_interactions i where i.org_id = p_org and i.created_by = m.user_id
       and i.kind = 'call' and i.outcome = 'connected' and i.created_at >= p_since),
    (select count(*) from public.lead_interactions i where i.org_id = p_org and i.created_by = m.user_id
       and i.kind = 'whatsapp' and i.created_at >= p_since),
    (select count(*) from public.visits v where v.org_id = p_org and coalesce(v.assigned_to, v.created_by) = m.user_id
       and v.status = 'completed' and v.scheduled_for >= p_since),
    (select count(*) from public.lead_interactions i where i.org_id = p_org and i.created_by = m.user_id
       and i.kind = 'status_change' and i.note like '%→ won%' and i.created_at >= p_since),
    (select count(*) from public.leads l where l.org_id = p_org and l.created_by = m.user_id and l.created_at >= p_since)
  from public.organization_members m
  left join public.profiles p on p.id = m.user_id
  left join auth.users u on u.id = m.user_id
  where m.org_id = p_org
  order by m.role = 'owner' desc, p.full_name nulls last;
end;
$$;

revoke all on function public.team_performance(uuid, timestamptz) from public, anon;
grant execute on function public.team_performance(uuid, timestamptz) to authenticated;
