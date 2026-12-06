-- Portal phase 1: richer listings, verified badges, admin review, duplicate check, listing reports,
-- agency reviews, saved-search and map support, city/locality pages, sitemap, and real ad campaigns.

-- ---------------------------------------------------------------------------
-- Listing details
-- ---------------------------------------------------------------------------

alter table public.properties
  add column if not exists amenities text[] not null default '{}',
  add column if not exists video_url text,
  add column if not exists floor_plan_url text,
  add column if not exists maintenance_monthly numeric(12, 2),
  add column if not exists deposit numeric(14, 2),
  add column if not exists available_from date,
  add column if not exists parking text,
  add column if not exists pets_allowed boolean,
  add column if not exists verified_at timestamptz,   -- set by Brix4 staff only
  add column if not exists reviewed_at timestamptz;   -- set by Brix4 staff only

alter table public.properties
  add constraint properties_amenities_check check (cardinality(amenities) <= 40),
  add constraint properties_video_url_check check (video_url is null or (video_url ~ '^https://' and length(video_url) <= 500)),
  add constraint properties_floor_plan_url_check check (floor_plan_url is null or (floor_plan_url ~ '^https://' and length(floor_plan_url) <= 500)),
  add constraint properties_maintenance_check check (maintenance_monthly is null or maintenance_monthly >= 0),
  add constraint properties_deposit_check check (deposit is null or deposit >= 0),
  add constraint properties_parking_check check (parking is null or parking in ('none', 'bike', 'car', 'car_bike'));

-- Agencies cannot verify or review their own listings.
create or replace function public.keep_staff_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_platform_admin() or current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.verified_at := null;
    new.reviewed_at := null;
  else
    new.verified_at := old.verified_at;
    new.reviewed_at := old.reviewed_at;
  end if;
  return new;
end;
$$;

drop trigger if exists properties_keep_staff_fields on public.properties;
create trigger properties_keep_staff_fields
before insert or update on public.properties
for each row execute function public.keep_staff_fields();

-- ---------------------------------------------------------------------------
-- Agencies: verified badge (staff), a short "about", and the state column fix
-- ---------------------------------------------------------------------------

alter table public.organizations
  add column if not exists verified_at timestamptz,
  add column if not exists about text check (about is null or length(about) <= 1000);

-- state was added in 20261207 without an update grant, so saving agency settings failed.
grant update (state, about) on public.organizations to authenticated;

-- ---------------------------------------------------------------------------
-- Reviews of agencies, from people who enquired with them
-- ---------------------------------------------------------------------------

create table public.agency_reviews (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  reviewer_name text not null check (length(reviewer_name) between 1 and 80),
  reviewer_phone text not null,
  phone_normalized text generated always as (public.normalize_in_phone(reviewer_phone)) stored,
  comment text check (comment is null or length(comment) <= 1000),
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  unique (org_id, phone_normalized)
);

alter table public.agency_reviews enable row level security;
-- Agencies read their own reviews; nobody writes directly (submit_agency_review / staff functions).
create policy "Members read their reviews" on public.agency_reviews
for select to authenticated using (public.is_org_member(org_id));

create or replace function public.submit_agency_review(p_slug text, p_name text, p_phone text, p_rating int, p_comment text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_phone text := public.normalize_in_phone(btrim(coalesce(p_phone, '')));
begin
  select o.id into v_org from public.organizations o where o.slug = lower(btrim(p_slug));
  if v_org is null or not public.org_is_live(v_org) then
    raise exception 'This agency is not on Brix4';
  end if;
  if length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 10 then
    raise exception 'Enter a valid phone number';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Pick a rating from 1 to 5';
  end if;
  -- Only people who enquired with this agency can review it.
  if not exists (select 1 from public.leads l where l.org_id = v_org and l.phone_normalized = v_phone) then
    raise exception 'Only people who have contacted this agency can review it';
  end if;
  insert into public.agency_reviews (org_id, rating, reviewer_name, reviewer_phone, comment)
  values (v_org, p_rating, left(btrim(p_name), 80), btrim(p_phone), nullif(left(btrim(coalesce(p_comment, '')), 1000), ''))
  on conflict (org_id, phone_normalized) do update
    set rating = excluded.rating, reviewer_name = excluded.reviewer_name, comment = excluded.comment, created_at = now();
end;
$$;

-- Published reviews, with the reviewer's first name and initial only.
create or replace function public.agency_public_reviews(p_slug text, p_limit int default 20)
returns table (rating int, reviewer text, comment text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.rating,
    split_part(r.reviewer_name, ' ', 1) || coalesce(' ' || nullif(left(split_part(r.reviewer_name, ' ', 2), 1), '') || '.', ''),
    r.comment, r.created_at
  from public.agency_reviews r
  join public.organizations o on o.id = r.org_id
  where o.slug = lower(btrim(p_slug)) and r.hidden_at is null
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100);
$$;

create or replace function public.org_rating(p_org uuid)
returns table (rating numeric, reviews bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select round(avg(r.rating)::numeric, 1), count(*)
  from public.agency_reviews r
  where r.org_id = p_org and r.hidden_at is null;
$$;

-- ---------------------------------------------------------------------------
-- Reports from portal visitors
-- ---------------------------------------------------------------------------

create table public.listing_reports (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  reason text not null check (reason in ('sold_or_rented', 'wrong_price', 'wrong_details', 'fake', 'broker_not_responding', 'other')),
  details text check (details is null or length(details) <= 1000),
  reporter_phone text check (reporter_phone is null or length(reporter_phone) <= 20),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution text check (resolution is null or resolution in ('hidden', 'dismissed'))
);
alter table public.listing_reports enable row level security;
-- No policies: written by report_listing(), read by staff functions.

create or replace function public.report_listing(p_property uuid, p_reason text, p_details text default null, p_phone text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.properties p where p.id = p_property and p.is_public) then
    raise exception 'Listing not found';
  end if;
  -- One open report per listing and reason is enough; more just add noise.
  if exists (select 1 from public.listing_reports r where r.property_id = p_property and r.reason = p_reason and r.resolved_at is null
             and r.created_at > now() - interval '1 day' and coalesce(r.reporter_phone, '') = coalesce(btrim(p_phone), '')) then
    return;
  end if;
  insert into public.listing_reports (property_id, reason, details, reporter_phone)
  values (p_property, p_reason, nullif(left(btrim(coalesce(p_details, '')), 1000), ''), nullif(left(btrim(coalesce(p_phone, '')), 20), ''));
end;
$$;

-- ---------------------------------------------------------------------------
-- Ad campaigns (real data for the Campaigns page)
-- ---------------------------------------------------------------------------

-- The v1 campaigns table (title, channel, budget) is reused: a campaign is spend on one lead source for a period.
alter table public.campaigns
  add column if not exists source text check (source is null or source in ('99acres', 'magicbricks', 'housing', 'nobroker', 'facebook', 'instagram', 'google', 'website', 'whatsapp', 'other')),
  add column if not exists started_on date not null default current_date,
  add column if not exists ended_on date,
  add column if not exists notes text check (notes is null or length(notes) <= 1000);
alter table public.campaigns alter column channel drop not null;
alter table public.campaigns add constraint campaigns_dates_check check (ended_on is null or ended_on >= started_on);

-- Leads and wins from each campaign's source while it ran.
create or replace function public.campaign_results(p_org uuid)
returns table (id uuid, leads bigint, won bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.id,
    count(l.id),
    count(l.id) filter (where l.status = 'won')
  from public.campaigns c
  left join public.leads l
    on l.org_id = c.org_id and l.source = c.source
   and l.created_at >= c.started_on::timestamptz
   and (c.ended_on is null or l.created_at < (c.ended_on + 1)::timestamptz)
  where c.org_id = p_org
  group by c.id;
$$;

-- ---------------------------------------------------------------------------
-- Portal search: more filters, map pins, ids (shortlist), since (saved searches), by agency
-- ---------------------------------------------------------------------------

drop function if exists public.portal_search(text, text, text, text, text, int, numeric, numeric, text, int, int);
drop function if exists public.portal_listing(uuid);

create or replace function public.portal_search(
  p_kind text default null,
  p_state text default null,
  p_city text default null,
  p_q text default null,
  p_type text default null,
  p_bhk int default null,
  p_min numeric default null,
  p_max numeric default null,
  p_sort text default 'newest',
  p_limit int default 24,
  p_offset int default 0,
  p_furnishing text default null,
  p_possession text default null,
  p_amenities text[] default null,     -- all of these
  p_verified boolean default null,     -- verified listing or verified agency
  p_photos boolean default null,
  p_pets boolean default null,
  p_ids uuid[] default null,           -- shortlist / compare / recently viewed
  p_since timestamptz default null,    -- new since (saved searches)
  p_agency text default null,          -- agency slug
  p_locality text default null         -- exact locality (locality pages)
)
returns table (
  id uuid,
  title text,
  property_type text,
  listing_kind text,
  market text,
  price numeric,
  bedrooms int,
  bathrooms int,
  area_sqft int,
  furnishing text,
  possession text,
  locality text,
  city text,
  state text,
  project_name text,
  hero_image_url text,
  photo_count int,
  amenities text[],
  latitude double precision,
  longitude double precision,
  verified boolean,
  created_at timestamptz,
  agency_name text,
  agency_slug text,
  agency_phone text,
  agency_whatsapp text,
  agency_verified boolean,
  total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.title, p.property_type, p.listing_kind, p.market, p.price, p.bedrooms, p.bathrooms, p.area_sqft,
    p.furnishing, p.possession, p.locality, p.city, p.state, p.project_name, p.hero_image_url,
    coalesce(array_length(p.media_urls, 1), 0), p.amenities, p.latitude, p.longitude, p.verified_at is not null, p.created_at,
    o.name, o.slug, o.phone, coalesce(o.whatsapp_number, o.phone), o.verified_at is not null,
    count(*) over ()
  from public.properties p
  join public.organizations o on o.id = p.org_id
  where p.is_public
    and p.status = 'available'
    and coalesce(o.subscription_status, 'trial') not in ('suspended', 'cancelled')
    and (p_kind is null or p.listing_kind = p_kind)
    and (p_state is null or p.state = p_state)
    and (p_city is null or lower(p.city) = lower(btrim(p_city)))
    and (p_locality is null or lower(btrim(p.locality)) = lower(btrim(p_locality)))
    and (p_type is null or p.property_type = p_type)
    and (p_bhk is null or (case when p_bhk >= 4 then p.bedrooms >= 4 else p.bedrooms = p_bhk end))
    and (p_min is null or p.price >= p_min)
    and (p_max is null or p.price <= p_max)
    and (p_furnishing is null or p.furnishing = p_furnishing)
    and (p_possession is null or p.possession = p_possession)
    and (p_amenities is null or p.amenities @> p_amenities)
    and (p_verified is not true or p.verified_at is not null or o.verified_at is not null)
    and (p_photos is not true or coalesce(array_length(p.media_urls, 1), 0) > 0)
    and (p_pets is not true or p.pets_allowed)
    and (p_ids is null or p.id = any (p_ids))
    and (p_since is null or p.created_at > p_since)
    and (p_agency is null or o.slug = lower(btrim(p_agency)))
    and (
      p_q is null or btrim(p_q) = ''
      or p.title ilike '%' || btrim(p_q) || '%'
      or p.locality ilike '%' || btrim(p_q) || '%'
      or p.project_name ilike '%' || btrim(p_q) || '%'
      or p.city ilike '%' || btrim(p_q) || '%'
    )
  order by
    case when p_sort = 'price_low' then p.price end asc nulls last,
    case when p_sort = 'price_high' then p.price end desc nulls last,
    case when p_sort = 'verified' then (p.verified_at is not null or o.verified_at is not null) end desc,
    p.created_at desc
  limit least(greatest(coalesce(p_limit, 24), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.portal_listing(p_id uuid)
returns table (
  id uuid,
  title text,
  property_type text,
  listing_kind text,
  market text,
  price numeric,
  bedrooms int,
  bathrooms int,
  area_sqft int,
  furnishing text,
  possession text,
  facing text,
  floor_number int,
  description text,
  locality text,
  city text,
  state text,
  project_name text,
  rera_number text,
  hero_image_url text,
  media_urls text[],
  latitude double precision,
  longitude double precision,
  amenities text[],
  video_url text,
  floor_plan_url text,
  maintenance_monthly numeric,
  deposit numeric,
  available_from date,
  parking text,
  pets_allowed boolean,
  verified boolean,
  created_at timestamptz,
  updated_at timestamptz,
  agency_name text,
  agency_slug text,
  agency_phone text,
  agency_whatsapp text,
  agency_rera text,
  agency_verified boolean,
  agency_rating numeric,
  agency_reviews bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.title, p.property_type, p.listing_kind, p.market, p.price, p.bedrooms, p.bathrooms, p.area_sqft,
    p.furnishing, p.possession, p.facing, p.floor_number, p.description, p.locality, p.city, p.state,
    p.project_name, p.rera_number, p.hero_image_url, p.media_urls, p.latitude, p.longitude,
    p.amenities, p.video_url, p.floor_plan_url, p.maintenance_monthly, p.deposit, p.available_from, p.parking, p.pets_allowed,
    p.verified_at is not null, p.created_at, p.updated_at,
    o.name, o.slug, o.phone, coalesce(o.whatsapp_number, o.phone), o.rera_agent_number, o.verified_at is not null,
    r.rating, coalesce(r.reviews, 0)
  from public.properties p
  join public.organizations o on o.id = p.org_id
  left join lateral public.org_rating(o.id) r on true
  where p.id = p_id
    and p.is_public
    and p.status = 'available'
    and coalesce(o.subscription_status, 'trial') not in ('suspended', 'cancelled');
$$;

-- Listings like this one: same city, kind and type, about the same size and price.
create or replace function public.portal_similar(p_id uuid, p_limit int default 6)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id
  from public.properties base
  join public.properties s on s.id <> base.id
    and s.city = base.city and s.listing_kind = base.listing_kind and s.property_type = base.property_type
    and s.is_public and s.status = 'available'
    and s.price between base.price * 0.7 and base.price * 1.3
    and (base.bedrooms is null or s.bedrooms between base.bedrooms - 1 and base.bedrooms + 1)
  join public.organizations o on o.id = s.org_id
  where base.id = p_id and coalesce(o.subscription_status, 'trial') not in ('suspended', 'cancelled')
  order by (lower(coalesce(s.locality, '')) = lower(coalesce(base.locality, ''))) desc, abs(s.price - base.price)
  limit least(greatest(coalesce(p_limit, 6), 1), 12);
$$;

-- An agency's public profile on the portal.
create or replace function public.portal_agency(p_slug text)
returns table (
  name text, slug text, city text, state text, phone text, whatsapp text, rera text, about text, logo_url text,
  verified boolean, rating numeric, reviews bigint, listings bigint, member_since timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name, o.slug, o.city, o.state, o.phone, coalesce(o.whatsapp_number, o.phone), o.rera_agent_number, o.about, o.logo_url,
    o.verified_at is not null, r.rating, coalesce(r.reviews, 0),
    (select count(*) from public.properties p where p.org_id = o.id and p.is_public and p.status = 'available'),
    o.created_at
  from public.organizations o
  left join lateral public.org_rating(o.id) r on true
  where o.slug = lower(btrim(p_slug)) and coalesce(o.subscription_status, 'trial') not in ('suspended', 'cancelled');
$$;

-- Localities of a city with listing counts and typical prices, for city pages.
create or replace function public.portal_localities(p_city text)
returns table (locality text, listings bigint, for_sale bigint, for_rent bigint, sale_price_per_sqft numeric, median_rent numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select initcap(lower(btrim(p.locality))),
    count(*),
    count(*) filter (where p.listing_kind = 'sale'),
    count(*) filter (where p.listing_kind = 'rent'),
    round(percentile_cont(0.5) within group (order by p.price / nullif(p.area_sqft, 0)) filter (where p.listing_kind = 'sale' and p.area_sqft > 0)::numeric),
    round(percentile_cont(0.5) within group (order by p.price) filter (where p.listing_kind = 'rent')::numeric)
  from public.properties p
  join public.organizations o on o.id = p.org_id
  where p.is_public and p.status = 'available' and lower(p.city) = lower(btrim(p_city))
    and nullif(btrim(p.locality), '') is not null
    and coalesce(o.subscription_status, 'trial') not in ('suspended', 'cancelled')
  group by initcap(lower(btrim(p.locality)))
  order by count(*) desc
  limit 100;
$$;

-- Everything the sitemap lists.
create or replace function public.portal_sitemap()
returns table (kind text, key text, sub text, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with live as (
    select p.* from public.properties p
    join public.organizations o on o.id = p.org_id
    where p.is_public and p.status = 'available' and coalesce(o.subscription_status, 'trial') not in ('suspended', 'cancelled')
  )
  select 'listing', id::text, null, updated_at from live
  union all
  select 'city', city, null, max(updated_at) from live group by city
  union all
  select 'locality', city, initcap(lower(btrim(locality))), max(updated_at) from live where nullif(btrim(locality), '') is not null group by city, initcap(lower(btrim(locality)))
  union all
  select 'agency', o.slug, null, max(l.updated_at) from live l join public.organizations o on o.id = l.org_id where o.slug is not null group by o.slug
  limit 45000;
$$;

-- ---------------------------------------------------------------------------
-- Staff: review queue, verify, hide, duplicates, reports, reviews
-- ---------------------------------------------------------------------------

drop function if exists public.admin_listings(text, text, text, text, uuid, integer);
create or replace function public.admin_listings(
  p_type text default null,
  p_kind text default null,
  p_status text default null,
  p_city text default null,
  p_org uuid default null,
  p_limit integer default 200,
  p_queue text default null            -- 'unreviewed' | 'reported' | 'verified'
)
returns table (
  id uuid, title text, property_type text, listing_kind text, status text, city text, locality text, price numeric,
  bedrooms integer, area_sqft integer, is_public boolean, photos integer, has_location boolean, created_at timestamptz,
  org_id uuid, agency text, verified boolean, reviewed boolean, open_reports bigint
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
    p.is_public, coalesce(cardinality(p.media_urls), 0), p.latitude is not null, p.created_at, p.org_id, o.name,
    p.verified_at is not null, p.reviewed_at is not null,
    (select count(*) from public.listing_reports r where r.property_id = p.id and r.resolved_at is null)
  from public.properties p
  join public.organizations o on o.id = p.org_id
  where (p_type is null or p.property_type = p_type)
    and (p_kind is null or p.listing_kind = p_kind)
    and (p_status is null or p.status = p_status)
    and (p_city is null or p.city ilike '%' || p_city || '%' or p.locality ilike '%' || p_city || '%')
    and (p_org is null or p.org_id = p_org)
    and (p_queue is null
      or (p_queue = 'unreviewed' and p.is_public and p.status = 'available' and p.reviewed_at is null)
      or (p_queue = 'reported' and exists (select 1 from public.listing_reports r where r.property_id = p.id and r.resolved_at is null))
      or (p_queue = 'verified' and p.verified_at is not null))
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 200), 1), 1000);
end;
$$;

-- approve: reviewed; verify: reviewed + verified badge; unverify: remove badge; hide: off the portal, reports closed.
create or replace function public.admin_moderate_listing(p_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();
  if p_action = 'approve' then
    update public.properties set reviewed_at = now() where id = p_id;
    update public.listing_reports set resolved_at = now(), resolution = 'dismissed' where property_id = p_id and resolved_at is null;
  elsif p_action = 'verify' then
    update public.properties set reviewed_at = now(), verified_at = now() where id = p_id;
  elsif p_action = 'unverify' then
    update public.properties set verified_at = null where id = p_id;
  elsif p_action = 'hide' then
    update public.properties set reviewed_at = now(), is_public = false where id = p_id;
    update public.listing_reports set resolved_at = now(), resolution = 'hidden' where property_id = p_id and resolved_at is null;
  else
    raise exception 'Unknown action %', p_action;
  end if;
end;
$$;

create or replace function public.admin_verify_agency(p_org uuid, p_verified boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();
  update public.organizations set verified_at = case when p_verified then now() end where id = p_org;
end;
$$;

-- Open reports, newest first.
create or replace function public.admin_reports()
returns table (id uuid, property_id uuid, title text, agency text, reason text, details text, reporter_phone text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();
  return query
  select r.id, p.id, p.title, o.name, r.reason, r.details, r.reporter_phone, r.created_at
  from public.listing_reports r
  join public.properties p on p.id = r.property_id
  join public.organizations o on o.id = p.org_id
  where r.resolved_at is null
  order by r.created_at desc
  limit 500;
end;
$$;

-- Public listings that look like the same home: same city, kind, BHK, area and project/locality, price within 5%.
create or replace function public.admin_duplicates()
returns table (group_key text, id uuid, title text, agency text, price numeric, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();
  return query
  with live as (
    select p.*, o.name as agency_name,
      lower(p.city) || '|' || p.listing_kind || '|' || coalesce(p.bedrooms::text, '-') || '|' || coalesce(p.area_sqft::text, '-') || '|'
        || lower(btrim(coalesce(nullif(p.project_name, ''), p.locality, ''))) as k
    from public.properties p join public.organizations o on o.id = p.org_id
    where p.is_public and p.status = 'available'
  ),
  pairs as (
    select distinct a.id from live a join live b on a.k = b.k and a.id <> b.id and abs(a.price - b.price) <= greatest(a.price, b.price) * 0.05
  )
  select l.k, l.id, l.title, l.agency_name, l.price, l.created_at
  from live l join pairs using (id)
  order by l.k, l.created_at
  limit 500;
end;
$$;

create or replace function public.admin_agency_reviews()
returns table (id uuid, agency text, rating int, reviewer_name text, reviewer_phone text, comment text, hidden boolean, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();
  return query
  select r.id, o.name, r.rating, r.reviewer_name, r.reviewer_phone, r.comment, r.hidden_at is not null, r.created_at
  from public.agency_reviews r join public.organizations o on o.id = r.org_id
  order by r.created_at desc
  limit 500;
end;
$$;

create or replace function public.admin_hide_review(p_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();
  update public.agency_reviews set hidden_at = case when p_hidden then now() end where id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_agencies gains the verified flag
-- ---------------------------------------------------------------------------

drop function if exists public.admin_agencies();
create function public.admin_agencies()
returns table (
  id uuid, name text, slug text, city text, phone text, plan text, subscription_status text, plan_ends_at timestamptz,
  admin_notes text, created_at timestamptz, owner_name text, owner_email text, members bigint, leads bigint, leads_30d bigint,
  listings bigint, last_active timestamptz, verified boolean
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
    ),
    o.verified_at is not null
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

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

do $$
declare f text;
begin
  foreach f in array array[
    'portal_search(text, text, text, text, text, int, numeric, numeric, text, int, int, text, text, text[], boolean, boolean, boolean, uuid[], timestamptz, text, text)',
    'portal_listing(uuid)', 'portal_similar(uuid, int)', 'portal_agency(text)', 'portal_localities(text)', 'portal_sitemap()',
    'agency_public_reviews(text, int)', 'submit_agency_review(text, text, text, int, text)', 'report_listing(uuid, text, text, text)',
    'org_rating(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  foreach f in array array[
    'admin_agencies()', 'admin_listings(text, text, text, text, uuid, integer, text)', 'admin_moderate_listing(uuid, text)', 'admin_verify_agency(uuid, boolean)',
    'admin_reports()', 'admin_duplicates()', 'admin_agency_reviews()', 'admin_hide_review(uuid, boolean)', 'campaign_results(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

create index if not exists properties_amenities_idx on public.properties using gin (amenities);
create index if not exists listing_reports_open_idx on public.listing_reports (property_id) where resolved_at is null;
