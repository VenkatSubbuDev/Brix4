-- Platform admin (super user), subscriptions, activity and listing location.
--
--   * platform_admins: Brix4 staff who can see every agency. Nobody can add themselves; add a row in the
--     SQL editor:  insert into public.platform_admins (user_id) select id from auth.users where email = '...';
--   * Admin data comes only through the admin_* functions below. Each one checks is_platform_admin() first,
--     so no service-role key is needed in the web app and brokers' RLS is unchanged.
--   * organizations: subscription status and end date next to the existing plan. Members can read them,
--     only admins (or billing, later) change them.
--   * profiles: last seen time, approximate city from the network (no GPS) and platform, for the admin panel.
--   * properties: latitude / longitude, set from the phone at the site.

-- ---------------------------------------------------------------------------
-- Admins
-- ---------------------------------------------------------------------------

create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;
-- No policies: the table is read only through is_platform_admin().

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

grant execute on function public.is_platform_admin() to authenticated;

create or replace function public.assert_platform_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only Brix4 admins can do this' using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Subscriptions
-- ---------------------------------------------------------------------------

alter table public.organizations
  add column subscription_status text not null default 'trial'
    check (subscription_status in ('trial', 'active', 'past_due', 'suspended', 'cancelled')),
  add column plan_ends_at timestamptz,
  add column admin_notes text;

-- Existing agencies are early pilot users.
update public.organizations set subscription_status = 'active' where plan = 'pilot';

-- ---------------------------------------------------------------------------
-- Activity
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column last_seen_at timestamptz,
  add column last_city text,
  add column last_region text,
  add column last_country text,
  add column last_platform text check (last_platform in ('web', 'android', 'ios'));

-- Called by the web app (city from the request's network location) and the phone app (no city).
-- Writes at most every 10 minutes per user. Empty arguments keep the previous values.
create or replace function public.record_activity(
  p_platform text,
  p_city text default null,
  p_region text default null,
  p_country text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return;
  end if;
  update public.profiles
  set last_seen_at = now(),
      last_platform = case when p_platform in ('web', 'android', 'ios') then p_platform else last_platform end,
      last_city = coalesce(nullif(left(btrim(p_city), 80), ''), last_city),
      last_region = coalesce(nullif(left(btrim(p_region), 80), ''), last_region),
      last_country = coalesce(nullif(left(btrim(p_country), 2), ''), last_country)
  where id = auth.uid()
    and (last_seen_at is null or last_seen_at < now() - interval '10 minutes' or last_platform is distinct from p_platform);
end;
$$;

revoke execute on function public.record_activity(text, text, text, text) from public, anon;
grant execute on function public.record_activity(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Listing location
-- ---------------------------------------------------------------------------

alter table public.properties
  add column latitude double precision check (latitude between -90 and 90),
  add column longitude double precision check (longitude between -180 and 180),
  add constraint properties_lat_lng_together check ((latitude is null) = (longitude is null));

-- ---------------------------------------------------------------------------
-- Admin reads
-- ---------------------------------------------------------------------------

-- Headline numbers and breakdowns for the admin home page.
create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  perform public.assert_platform_admin();

  select jsonb_build_object(
    'agencies', (select count(*) from public.organizations),
    'users', (select count(*) from public.profiles),
    'active_7d', (select count(*) from public.profiles where last_seen_at > now() - interval '7 days'),
    'active_30d', (select count(*) from public.profiles where last_seen_at > now() - interval '30 days'),
    'new_agencies_30d', (select count(*) from public.organizations where created_at > now() - interval '30 days'),
    'leads', (select count(*) from public.leads),
    'leads_30d', (select count(*) from public.leads where created_at > now() - interval '30 days'),
    'listings', (select count(*) from public.properties),
    'listings_available', (select count(*) from public.properties where status = 'available'),
    'agent_sites', (select count(*) from public.organizations where slug is not null),
    'by_status', coalesce((
      select jsonb_object_agg(subscription_status, n)
      from (select subscription_status, count(*) as n from public.organizations group by 1) s
    ), '{}'::jsonb),
    'by_plan', coalesce((
      select jsonb_object_agg(plan, n)
      from (select plan, count(*) as n from public.organizations group by 1) s
    ), '{}'::jsonb),
    'listings_by_type', coalesce((
      select jsonb_object_agg(property_type, n)
      from (select property_type, count(*) as n from public.properties group by 1) s
    ), '{}'::jsonb),
    'leads_by_source', coalesce((
      select jsonb_object_agg(coalesce(source, 'unknown'), n)
      from (select source, count(*) as n from public.leads group by 1) s
    ), '{}'::jsonb),
    'leads_by_status', coalesce((
      select jsonb_object_agg(status, n)
      from (select status, count(*) as n from public.leads group by 1) s
    ), '{}'::jsonb),
    'users_by_city', coalesce((
      select jsonb_agg(jsonb_build_object('city', city, 'n', n) order by n desc)
      from (
        select coalesce(last_city, 'Unknown') as city, count(*) as n
        from public.profiles group by 1 order by 2 desc limit 10
      ) s
    ), '[]'::jsonb),
    'signups_by_week', coalesce((
      select jsonb_agg(jsonb_build_object('week', week, 'n', n) order by week)
      from (
        select date_trunc('week', created_at)::date as week, count(*) as n
        from public.organizations
        where created_at > now() - interval '12 weeks'
        group by 1
      ) s
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

-- Every agency with its owner, size and activity.
create or replace function public.admin_agencies()
returns table (
  id uuid,
  name text,
  slug text,
  city text,
  phone text,
  plan text,
  subscription_status text,
  plan_ends_at timestamptz,
  admin_notes text,
  created_at timestamptz,
  owner_name text,
  owner_email text,
  members bigint,
  leads bigint,
  leads_30d bigint,
  listings bigint,
  last_active timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();

  return query
  select
    o.id, o.name, o.slug, o.city, o.phone, o.plan, o.subscription_status, o.plan_ends_at, o.admin_notes, o.created_at,
    owner.full_name, owner.email::text,
    (select count(*) from public.organization_members m where m.org_id = o.id),
    (select count(*) from public.leads l where l.org_id = o.id),
    (select count(*) from public.leads l where l.org_id = o.id and l.created_at > now() - interval '30 days'),
    (select count(*) from public.properties p where p.org_id = o.id),
    (
      select max(pr.last_seen_at)
      from public.organization_members m join public.profiles pr on pr.id = m.user_id
      where m.org_id = o.id
    )
  from public.organizations o
  left join lateral (
    select pr.full_name, u.email
    from public.organization_members m
    join auth.users u on u.id = m.user_id
    left join public.profiles pr on pr.id = m.user_id
    where m.org_id = o.id and m.role = 'owner'
    order by m.created_at
    limit 1
  ) owner on true
  order by o.created_at desc;
end;
$$;

-- Every user with their agencies and last activity.
create or replace function public.admin_users()
returns table (
  id uuid,
  full_name text,
  email text,
  agencies text,
  roles text,
  created_at timestamptz,
  last_seen_at timestamptz,
  last_city text,
  last_region text,
  last_platform text,
  is_admin boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();

  return query
  select
    u.id, pr.full_name, u.email::text,
    (select string_agg(o.name, ', ' order by m.created_at) from public.organization_members m
       join public.organizations o on o.id = m.org_id where m.user_id = u.id),
    (select string_agg(distinct m.role, ', ') from public.organization_members m where m.user_id = u.id),
    pr.created_at, pr.last_seen_at, pr.last_city, pr.last_region, pr.last_platform,
    exists (select 1 from public.platform_admins a where a.user_id = u.id)
  from auth.users u
  left join public.profiles pr on pr.id = u.id
  order by pr.last_seen_at desc nulls last, pr.created_at desc;
end;
$$;

-- Listings across all agencies. Filters are optional.
create or replace function public.admin_listings(
  p_type text default null,
  p_kind text default null,
  p_status text default null,
  p_city text default null,
  p_org uuid default null,
  p_limit integer default 200
)
returns table (
  id uuid,
  title text,
  property_type text,
  listing_kind text,
  status text,
  city text,
  locality text,
  price numeric,
  bedrooms integer,
  area_sqft integer,
  is_public boolean,
  photos integer,
  has_location boolean,
  created_at timestamptz,
  org_id uuid,
  agency text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();

  return query
  select
    p.id, p.title, p.property_type, p.listing_kind, p.status, p.city, p.locality, p.price, p.bedrooms, p.area_sqft,
    p.is_public, coalesce(cardinality(p.media_urls), 0), p.latitude is not null, p.created_at, p.org_id, o.name
  from public.properties p
  join public.organizations o on o.id = p.org_id
  where (p_type is null or p.property_type = p_type)
    and (p_kind is null or p.listing_kind = p_kind)
    and (p_status is null or p.status = p_status)
    and (p_city is null or p.city ilike '%' || p_city || '%' or p.locality ilike '%' || p_city || '%')
    and (p_org is null or p.org_id = p_org)
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 200), 1), 1000);
end;
$$;

-- Team of one agency, for its admin page.
create or replace function public.admin_agency_members(p_org uuid)
returns table (
  user_id uuid,
  full_name text,
  email text,
  role text,
  joined_at timestamptz,
  last_seen_at timestamptz,
  last_city text,
  last_platform text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();

  return query
  select m.user_id, pr.full_name, u.email::text, m.role, m.created_at, pr.last_seen_at, pr.last_city, pr.last_platform
  from public.organization_members m
  join auth.users u on u.id = m.user_id
  left join public.profiles pr on pr.id = m.user_id
  where m.org_id = p_org
  order by m.created_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin writes
-- ---------------------------------------------------------------------------

create or replace function public.admin_update_subscription(
  p_org uuid,
  p_plan text,
  p_status text,
  p_plan_ends_at timestamptz default null,
  p_notes text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();

  update public.organizations
  set plan = p_plan,
      subscription_status = p_status,
      plan_ends_at = p_plan_ends_at,
      admin_notes = nullif(btrim(p_notes), '')
  where id = p_org;

  if not found then
    raise exception 'Agency not found';
  end if;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'assert_platform_admin()',
    'admin_overview()',
    'admin_agencies()',
    'admin_users()',
    'admin_listings(text, text, text, text, uuid, integer)',
    'admin_agency_members(uuid)',
    'admin_update_subscription(uuid, text, text, timestamptz, text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

-- A suspended agency's public site goes offline.
create or replace function public.get_agent_site(p_slug text)
returns table (
  org_id uuid,
  name text,
  slug text,
  city text,
  phone text,
  whatsapp_number text,
  rera_agent_number text,
  logo_url text
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.name, o.slug, o.city, o.phone, o.whatsapp_number, o.rera_agent_number, o.logo_url
  from public.organizations o
  where o.slug = lower(btrim(p_slug))
    and o.subscription_status <> 'suspended';
$$;
