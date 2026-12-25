-- Buyers sign in to open a property (the owner's decision, 25 Dec 2026).
--
-- Search, city, locality and agency pages stay open and show cards. Signed-out visitors, and Google, get a short
-- preview of a property or project: main photo, title, price, area, BHK and place. Everything else, and every phone
-- number, comes back only for a signed-in caller. This file enforces that in the database, whatever the screen does.
--
-- Apply this BEFORE deploying the code that uses it. Apply 20261226010000_close_public_properties.sql AFTER.

-- ---------------------------------------------------------------------------
-- Property and project pages, search, agency profile
-- ---------------------------------------------------------------------------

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
  agency_reviews bigint,
  posted_by text,
  featured boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.title, p.property_type, p.listing_kind,
    case when v.signed_in then p.market end, p.price, p.bedrooms,
    case when v.signed_in then p.bathrooms end, p.area_sqft,
    case when v.signed_in then p.furnishing end,
    case when v.signed_in then p.possession end,
    case when v.signed_in then p.facing end,
    case when v.signed_in then p.floor_number end,
    case when v.signed_in then p.description end, p.locality, p.city, p.state,
    case when v.signed_in then p.project_name end,
    case when v.signed_in then p.rera_number end,
    coalesce(p.hero_image_url, p.media_urls[1]),
    case when v.signed_in then p.media_urls else '{}' end,
    case when v.signed_in then p.latitude end,
    case when v.signed_in then p.longitude end,
    case when v.signed_in then p.amenities else '{}' end,
    case when v.signed_in then p.video_url end,
    case when v.signed_in then p.floor_plan_url end,
    case when v.signed_in then p.maintenance_monthly end,
    case when v.signed_in then p.deposit end,
    case when v.signed_in then p.available_from end,
    case when v.signed_in then p.parking end,
    case when v.signed_in then p.pets_allowed end,
    p.verified_at is not null, p.created_at, p.updated_at,
    o.name, case when o.kind = 'owner' then null else o.slug end,
    case when v.signed_in then o.phone end,
    case when v.signed_in then coalesce(o.whatsapp_number, o.phone) end,
    case when v.signed_in then o.rera_agent_number end, o.verified_at is not null,
    r.rating, coalesce(r.reviews, 0),
    case when o.kind = 'owner' then 'owner' else 'agent' end, coalesce(p.featured_until > now(), false)
  from (select (select auth.uid()) is not null as signed_in) v
  cross join public.properties p
  join public.organizations o on o.id = p.org_id
  left join lateral public.org_rating(o.id) r on true
  where p.id = p_id
    and p.is_public
    and p.status = 'available'
    and coalesce(o.subscription_status, 'trial') not in ('suspended', 'cancelled');
$$;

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
  p_locality text default null,        -- exact locality (locality pages)
  p_posted_by text default null        -- 'owner' (private owners) or 'agent'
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
  posted_by text,
  featured boolean,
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
    coalesce(array_length(p.media_urls, 1), 0),
    case when v.signed_in then p.amenities else '{}' end,
    -- Signed out, the map shows the area (about 1 km), not the building.
    case when v.signed_in then p.latitude else round(p.latitude::numeric, 2)::double precision end,
    case when v.signed_in then p.longitude else round(p.longitude::numeric, 2)::double precision end,
    p.verified_at is not null, p.created_at,
    o.name, case when o.kind = 'owner' then null else o.slug end, 
    case when v.signed_in then o.phone end, case when v.signed_in then coalesce(o.whatsapp_number, o.phone) end, o.verified_at is not null,
    case when o.kind = 'owner' then 'owner' else 'agent' end, coalesce(p.featured_until > now(), false),
    count(*) over ()
  from (select (select auth.uid()) is not null as signed_in) v
  cross join public.properties p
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
    and (p_posted_by is null or o.kind = case when p_posted_by = 'owner' then 'owner' else 'agency' end)
    and (
      p_q is null or btrim(p_q) = ''
      or p.title ilike '%' || btrim(p_q) || '%'
      or p.locality ilike '%' || btrim(p_q) || '%'
      or p.project_name ilike '%' || btrim(p_q) || '%'
      or p.city ilike '%' || btrim(p_q) || '%'
    )
  order by
    case when coalesce(p_sort, 'newest') in ('newest', 'verified') then coalesce(p.featured_until > now(), false) end desc,
    case when p_sort = 'price_low' then p.price end asc nulls last,
    case when p_sort = 'price_high' then p.price end desc nulls last,
    case when p_sort = 'verified' then (p.verified_at is not null or o.verified_at is not null) end desc,
    p.created_at desc
  limit least(greatest(coalesce(p_limit, 24), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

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
  select o.name, o.slug, o.city, o.state, 
    case when (select auth.uid()) is not null then o.phone end, case when (select auth.uid()) is not null then coalesce(o.whatsapp_number, o.phone) end, o.rera_agent_number, o.about, o.logo_url,
    o.verified_at is not null, r.rating, coalesce(r.reviews, 0),
    (select count(*) from public.properties p where p.org_id = o.id and p.is_public and p.status = 'available'),
    o.created_at
  from public.organizations o
  left join lateral public.org_rating(o.id) r on true
  where o.slug = lower(btrim(p_slug)) and coalesce(o.subscription_status, 'trial') not in ('suspended', 'cancelled');
$$;

create or replace function public.portal_project(p_id uuid)
returns table (
  id uuid, name text, builder text, city text, state text, locality text, rera_number text, stage text, possession_date date,
  description text, amenities text[], unit_types jsonb, total_units int, land_acres numeric, hero_image_url text, media_urls text[],
  brochure_url text, video_url text, latitude double precision, longitude double precision, updated_at timestamptz,
  agency_name text, agency_slug text, agency_phone text, agency_whatsapp text, agency_verified boolean, listing_ids uuid[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select j.id, j.name, j.builder, j.city, j.state, j.locality,
    case when v.signed_in then j.rera_number end, j.stage, j.possession_date,
    case when v.signed_in then j.description end,
    case when v.signed_in then j.amenities else '{}' end,
    j.unit_types,
    case when v.signed_in then j.total_units end,
    case when v.signed_in then j.land_acres end,
    coalesce(j.hero_image_url, j.media_urls[1]),
    case when v.signed_in then j.media_urls else '{}' end,
    case when v.signed_in then j.brochure_url end,
    case when v.signed_in then j.video_url end,
    case when v.signed_in then j.latitude end,
    case when v.signed_in then j.longitude end,
    j.updated_at, o.name, o.slug,
    case when v.signed_in then o.phone end,
    case when v.signed_in then coalesce(o.whatsapp_number, o.phone) end, o.verified_at is not null,
    array(select p.id from public.properties p where p.project_id = j.id and p.is_public and p.status = 'available' order by p.price limit 60)
  from (select (select auth.uid()) is not null as signed_in) v
  cross join public.projects j
  join public.organizations o on o.id = j.org_id
  where j.id = p_id and j.is_public and public.org_is_live(j.org_id);
$$;

-- ---------------------------------------------------------------------------
-- Contact forms need an account
-- ---------------------------------------------------------------------------

create or replace function public.submit_portal_inquiry(
  p_property_id uuid,
  p_name text,
  p_phone text,
  p_message text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_title text;
begin
  select p.org_id, p.title into v_org, v_title
  from public.properties p
  where p.id = p_property_id and p.is_public and p.status = 'available';
  if v_org is null or not public.org_is_live(v_org) then
    raise exception 'This listing is no longer available';
  end if;
  if auth.uid() is null then
    raise exception 'Sign in to contact the owner or agent' using errcode = '42501';
  end if;
  perform public.record_outside_lead(v_org, p_name, p_phone, null, p_message, p_property_id, 'website', 'Brix4 portal inquiry');
  insert into public.buyer_enquiries (user_id, property_id, title, agency_name, agency_phone, agency_whatsapp, message)
  select auth.uid(), p_property_id, v_title, o.name, o.phone, coalesce(o.whatsapp_number, o.phone), nullif(left(btrim(coalesce(p_message, '')), 2000), '')
  from public.organizations o where o.id = v_org;
end;
$$;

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
  v_title text;
  v_lead uuid;
  v_assignee uuid;
  v_ist text;
begin
  select p.org_id, p.title into v_org, v_title
  from public.properties p
  where p.id = p_property_id and p.is_public and p.status = 'available';
  if v_org is null or not public.org_is_live(v_org) then
    raise exception 'This listing is no longer available';
  end if;
  if auth.uid() is null then
    raise exception 'Sign in to book a visit' using errcode = '42501';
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
-- What a signed-in buyer opened or contacted
-- ---------------------------------------------------------------------------

-- One row per buyer, page and action. Views stay here: agents can't read them and they never become leads.
create table public.buyer_activity (
  user_id uuid not null references auth.users(id) on delete cascade,
  target_kind text not null check (target_kind in ('property', 'project', 'agency')),
  target_id uuid not null,
  action text not null check (action in ('view', 'call', 'whatsapp')),
  times int not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (user_id, target_kind, target_id, action)
);
create index buyer_activity_recent_idx on public.buyer_activity (user_id, last_at desc);
alter table public.buyer_activity enable row level security;
create policy "Buyers read their activity" on public.buyer_activity for select to authenticated using (user_id = auth.uid());
create policy "Buyers clear their activity" on public.buyer_activity for delete to authenticated using (user_id = auth.uid());
revoke all on public.buyer_activity from anon, authenticated;
grant select, delete on public.buyer_activity to authenticated;

-- The live agency behind a public property, project or agency profile.
create or replace function public.portal_target(p_kind text, p_id uuid, out org_id uuid, out title text)
language sql
stable
security definer
set search_path = ''
as $$
  select t.org_id, t.title from (
    select p.org_id, p.title from public.properties p where p_kind = 'property' and p.id = p_id and p.is_public and p.status = 'available'
    union all
    select j.org_id, j.name from public.projects j where p_kind = 'project' and j.id = p_id and j.is_public
    union all
    select o.id, o.name from public.organizations o where p_kind = 'agency' and o.id = p_id and o.kind = 'agency'
  ) t
  where public.org_is_live(t.org_id);
$$;
revoke all on function public.portal_target(text, uuid) from public, anon, authenticated;

create or replace function public.record_view(p_kind text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
begin
  if v_uid is null then
    return;
  end if;
  select t.org_id into v_org from public.portal_target(p_kind, p_id) t;
  -- Agents looking at their own listings aren't buyers.
  if v_org is null or exists (select 1 from public.organization_members m where m.org_id = v_org and m.user_id = v_uid) then
    return;
  end if;
  insert into public.buyer_activity (user_id, target_kind, target_id, action) values (v_uid, p_kind, p_id, 'view')
  on conflict (user_id, target_kind, target_id, action) do update set times = public.buyer_activity.times + 1, last_at = now();
end;
$$;

-- A tap on Call or WhatsApp: the agent gets a lead with the buyer's name, number and the listing.
-- The same buyer tapping the same page again within a day adds nothing; later taps add a note to the same lead.
-- For an agency profile p_id is null and p_slug names it (profile pages don't carry the organisation's id).
create or replace function public.record_contact(p_kind text, p_channel text, p_id uuid default null, p_slug text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid := p_id;
  v_org uuid;
  v_title text;
  v_name text;
  v_phone text;
  v_recent boolean;
  v_did text;
begin
  if v_uid is null then
    raise exception 'Sign in to contact the owner or agent' using errcode = '42501';
  end if;
  if p_channel is null or p_channel not in ('call', 'whatsapp') then
    raise exception 'Unknown contact type';
  end if;
  if p_kind = 'agency' then
    select o.id into v_id from public.organizations o where o.slug = lower(btrim(p_slug));
  end if;
  select t.org_id, t.title into v_org, v_title from public.portal_target(p_kind, v_id) t;
  if v_org is null then
    raise exception 'This listing is no longer available';
  end if;
  if exists (select 1 from public.organization_members m where m.org_id = v_org and m.user_id = v_uid) then
    return false;
  end if;
  select btrim(pr.full_name), btrim(pr.phone) into v_name, v_phone from public.profiles pr where pr.id = v_uid;
  if coalesce(v_name, '') = '' or length(regexp_replace(coalesce(v_phone, ''), '\D', '', 'g')) < 10 then
    raise exception 'Add your name and mobile number first';
  end if;

  -- Two quick taps must not both count as the first one.
  perform pg_advisory_xact_lock(hashtext('contact' || v_uid::text || v_id::text));
  select exists (
    select 1 from public.buyer_activity a
    where a.user_id = v_uid and a.target_kind = p_kind and a.target_id = v_id and a.action in ('call', 'whatsapp')
      and a.last_at > now() - interval '1 day'
  ) into v_recent;
  insert into public.buyer_activity (user_id, target_kind, target_id, action) values (v_uid, p_kind, v_id, p_channel)
  on conflict (user_id, target_kind, target_id, action) do update set times = public.buyer_activity.times + 1, last_at = now();
  if v_recent then
    return false;
  end if;

  v_did := case p_channel when 'call' then 'Tapped Call' else 'Tapped WhatsApp' end;
  perform public.record_outside_lead(v_org, left(v_name, 120), v_phone, null,
    case p_kind when 'project' then 'Project: ' || v_title when 'agency' then 'From your agent profile' end,
    case when p_kind = 'property' then v_id end, 'website', v_did || ' on Brix4');
  insert into public.buyer_enquiries (user_id, property_id, title, agency_name, agency_phone, agency_whatsapp, message)
  select v_uid, case when p_kind = 'property' then v_id end, v_title, o.name, o.phone, coalesce(o.whatsapp_number, o.phone), v_did
  from public.organizations o where o.id = v_org;
  return true;
end;
$$;

revoke all on function public.record_view(text, uuid) from public, anon;
revoke all on function public.record_contact(text, text, uuid, text) from public, anon;
grant execute on function public.record_view(text, uuid) to authenticated;
grant execute on function public.record_contact(text, text, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Agents' own sites (<name>.brix4.com) keep showing their listings to everyone. They used to read the properties
-- table directly; this returns the same columns for one agency, so the table itself can be closed.
-- ---------------------------------------------------------------------------

create or replace function public.agent_site_listings(p_slug text)
returns table (
  id uuid, title text, property_type text, listing_kind text, city text, locality text, price numeric, bedrooms int, area_sqft int,
  furnishing text, possession text, description text, media_urls text[], latitude double precision, longitude double precision
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.title, p.property_type, p.listing_kind, p.city, p.locality, p.price, p.bedrooms, p.area_sqft,
    p.furnishing, p.possession, p.description, p.media_urls, p.latitude, p.longitude
  from public.properties p
  join public.organizations o on o.id = p.org_id
  where o.slug = lower(btrim(p_slug)) and o.kind = 'agency' and o.subscription_status <> 'suspended'
    and p.is_public and p.status = 'available'
  order by p.updated_at desc
  limit 100;
$$;
revoke all on function public.agent_site_listings(text) from public;
grant execute on function public.agent_site_listings(text) to anon, authenticated;
