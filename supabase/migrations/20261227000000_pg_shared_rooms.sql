-- PGs and shared rooms: who a place is for, how many share a room, and whether meals are included.
-- Adds the "Room in shared flat" property type and lets buyers search PGs and shared rooms together.
--
-- Needs 20261226000000 first. Apply this BEFORE deploying the code that uses it; the code already live keeps working.

alter table public.properties
  add column pg_for text check (pg_for in ('men', 'women', 'any')),
  add column room_sharing int[] check (room_sharing <@ array[1, 2, 3, 4]),
  add column meals_included boolean;

alter table public.properties drop constraint properties_property_type_check;
alter table public.properties add constraint properties_property_type_check check (
  property_type in (
    'apartment', 'villa', 'independent_house', 'plot', 'commercial_office', 'commercial_shop',
    'warehouse', 'agricultural_land', 'pg_hostel', 'shared_room'
  )
) not valid;

-- ---------------------------------------------------------------------------
-- Search and property page
-- ---------------------------------------------------------------------------

drop function public.portal_search(text, text, text, text, text, int, numeric, numeric, text, int, int, text, text, text[], boolean, boolean, boolean, uuid[], timestamptz, text, text, text);
drop function public.portal_listing(uuid);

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
  featured boolean,
  pg_for text,
  room_sharing int[],
  meals_included boolean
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
    case when o.kind = 'owner' then 'owner' else 'agent' end, coalesce(p.featured_until > now(), false),
    case when v.signed_in then p.pg_for end,
    case when v.signed_in then p.room_sharing end,
    case when v.signed_in then p.meals_included end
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
  p_posted_by text default null,       -- 'owner' (private owners) or 'agent'
  p_pg_for text default null,          -- 'men' or 'women': places for them, and places for anyone
  p_sharing int default null,          -- 1 = private room, 2, 3, 4 = four or more
  p_meals boolean default null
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
  total_count bigint,
  pg_for text,
  room_sharing int[],
  meals_included boolean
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
    count(*) over (), p.pg_for, p.room_sharing, p.meals_included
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
    -- 'shared_living' is PGs and shared rooms together
    and (p_type is null or p.property_type = p_type or (p_type = 'shared_living' and p.property_type in ('pg_hostel', 'shared_room')))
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
    and (p_pg_for is null or p.pg_for in (p_pg_for, 'any'))
    and (p_sharing is null or p.room_sharing @> array[p_sharing])
    and (p_meals is not true or p.meals_included)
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

revoke all on function public.portal_listing(uuid) from public;
grant execute on function public.portal_listing(uuid) to anon, authenticated;
revoke all on function public.portal_search(text, text, text, text, text, int, numeric, numeric, text, int, int, text, text, text[], boolean, boolean, boolean, uuid[], timestamptz, text, text, text, text, int, boolean) from public;
grant execute on function public.portal_search(text, text, text, text, text, int, numeric, numeric, text, int, int, text, text, text[], boolean, boolean, boolean, uuid[], timestamptz, text, text, text, text, int, boolean) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Small changes to functions that stay otherwise as they are. Each is edited in place, so other changes to them
-- (the email wording, for one) are kept, and this file stops with an error if the line it needs isn't there.
--   * Saved-search alerts respect the new filters.
--   * The rent of one bed doesn't pull down an area's typical rent.
-- ---------------------------------------------------------------------------

do $patch$
declare
  c record;
  v_def text;
begin
  for c in
    select * from (values
      ('public.queue_search_alerts()',
        $q$p_posted_by => f ->> 'postedBy'$q$,
        $q$p_posted_by => f ->> 'postedBy', p_pg_for => f ->> 'pgFor', p_sharing => (f ->> 'sharing')::int, p_meals => nullif((f ->> 'meals')::boolean, false)$q$),
      ('public.portal_localities(text)',
        $q$(order by p.price) filter (where p.listing_kind = 'rent')$q$,
        $q$(order by p.price) filter (where p.listing_kind = 'rent' and p.property_type not in ('pg_hostel', 'shared_room'))$q$),
      ('public.portal_locality_trend(text, text)',
        $q$as m, p.listing_kind, p.price$q$,
        $q$as m, case when p.property_type in ('pg_hostel', 'shared_room') then 'shared' else p.listing_kind end as listing_kind, p.price$q$)
    ) as t (fn, find, put)
  loop
    v_def := pg_get_functiondef(c.fn::regprocedure);
    if position(c.find in v_def) = 0 then
      raise exception '% does not contain: %', c.fn, c.find;
    end if;
    execute replace(v_def, c.find, c.put);
  end loop;
end
$patch$;
