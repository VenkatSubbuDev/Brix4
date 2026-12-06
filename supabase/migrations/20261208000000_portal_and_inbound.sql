-- Property portal on brix4.com, and leads pushed in from 99acres / MagicBricks / Housing / Facebook etc.
--
--   * portal_search / portal_listing / portal_cities: public listings from every active agency, with the
--     agency's public contact details. Only listings marked public and available; suspended or cancelled
--     agencies are hidden. Owner details and commission never leave property_private.
--   * submit_portal_inquiry: a buyer on the portal asks about a listing; the listing's agency gets a lead.
--   * lead_inbound_keys + inbound_lead: each agency gets a secret key. A portal's CRM push, an email-forwarding
--     service or Zapier/Make posts leads to /api/inbound/<key>, which calls inbound_lead().

-- ---------------------------------------------------------------------------
-- Shared: create a lead from outside (website, portal, inbound), or note a repeat on the existing one.
-- ---------------------------------------------------------------------------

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

  insert into public.lead_interactions (org_id, lead_id, kind, note, created_by)
  values (p_org, v_lead, 'note', p_label || coalesce(' about ' || v_title, '') || coalesce(': ' || v_message, ''), null);

  return v_lead;
end;
$$;

revoke all on function public.record_outside_lead(uuid, text, text, text, text, uuid, text, text) from public, anon, authenticated;

-- An agency counts as live on the portal unless it is suspended or cancelled.
create or replace function public.org_is_live(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.organizations o
    where o.id = p_org and coalesce(o.subscription_status, 'trial') not in ('suspended', 'cancelled')
  );
$$;

-- ---------------------------------------------------------------------------
-- Portal
-- ---------------------------------------------------------------------------

create or replace function public.portal_search(
  p_kind text default null,          -- 'sale' | 'rent'
  p_state text default null,
  p_city text default null,
  p_q text default null,             -- locality, project or title
  p_type text default null,
  p_bhk int default null,            -- 4 means 4 or more
  p_min numeric default null,
  p_max numeric default null,
  p_sort text default 'newest',      -- newest | price_low | price_high
  p_limit int default 24,
  p_offset int default 0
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
  created_at timestamptz,
  agency_name text,
  agency_slug text,
  agency_phone text,
  agency_whatsapp text,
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
    coalesce(array_length(p.media_urls, 1), 0), p.created_at,
    o.name, o.slug, o.phone, coalesce(o.whatsapp_number, o.phone),
    count(*) over ()
  from public.properties p
  join public.organizations o on o.id = p.org_id
  where p.is_public
    and p.status = 'available'
    and coalesce(o.subscription_status, 'trial') not in ('suspended', 'cancelled')
    and (p_kind is null or p.listing_kind = p_kind)
    and (p_state is null or p.state = p_state)
    and (p_city is null or lower(p.city) = lower(btrim(p_city)))
    and (p_type is null or p.property_type = p_type)
    and (p_bhk is null or (case when p_bhk >= 4 then p.bedrooms >= 4 else p.bedrooms = p_bhk end))
    and (p_min is null or p.price >= p_min)
    and (p_max is null or p.price <= p_max)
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
    p.created_at desc
  limit least(greatest(coalesce(p_limit, 24), 1), 60)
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
  created_at timestamptz,
  agency_name text,
  agency_slug text,
  agency_phone text,
  agency_whatsapp text,
  agency_rera text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.title, p.property_type, p.listing_kind, p.market, p.price, p.bedrooms, p.bathrooms, p.area_sqft,
    p.furnishing, p.possession, p.facing, p.floor_number, p.description, p.locality, p.city, p.state,
    p.project_name, p.rera_number, p.hero_image_url, p.media_urls, p.latitude::double precision,
    p.longitude::double precision, p.created_at,
    o.name, o.slug, o.phone, coalesce(o.whatsapp_number, o.phone), o.rera_agent_number
  from public.properties p
  join public.organizations o on o.id = p.org_id
  where p.id = p_id
    and p.is_public
    and p.status = 'available'
    and coalesce(o.subscription_status, 'trial') not in ('suspended', 'cancelled');
$$;

-- Cities with live listings, for the portal's city picker.
create or replace function public.portal_cities()
returns table (city text, state text, listings bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select p.city, max(p.state), count(*)
  from public.properties p
  join public.organizations o on o.id = p.org_id
  where p.is_public and p.status = 'available'
    and coalesce(o.subscription_status, 'trial') not in ('suspended', 'cancelled')
  group by p.city
  order by count(*) desc, p.city
  limit 60;
$$;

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
begin
  select p.org_id into v_org
  from public.properties p
  where p.id = p_property_id and p.is_public and p.status = 'available';
  if v_org is null or not public.org_is_live(v_org) then
    raise exception 'This listing is no longer available';
  end if;
  perform public.record_outside_lead(v_org, p_name, p_phone, null, p_message, p_property_id, 'website', 'Brix4 portal inquiry');
end;
$$;

-- The agent-site form now shares the same lead logic.
create or replace function public.submit_inquiry(
  p_slug text,
  p_name text,
  p_phone text,
  p_message text default null,
  p_property_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_property uuid;
begin
  select o.id into v_org from public.organizations o where o.slug = lower(btrim(p_slug));
  if v_org is null then
    raise exception 'This agent site does not exist';
  end if;
  select p.id into v_property from public.properties p where p.id = p_property_id and p.org_id = v_org and p.is_public;
  perform public.record_outside_lead(v_org, p_name, p_phone, null, p_message, v_property, 'website', 'Website inquiry');
end;
$$;

revoke all on function public.portal_search(text, text, text, text, text, int, numeric, numeric, text, int, int) from public;
revoke all on function public.portal_listing(uuid) from public;
revoke all on function public.portal_cities() from public;
revoke all on function public.submit_portal_inquiry(uuid, text, text, text) from public;
revoke all on function public.org_is_live(uuid) from public;
grant execute on function public.portal_search(text, text, text, text, text, int, numeric, numeric, text, int, int) to anon, authenticated;
grant execute on function public.portal_listing(uuid) to anon, authenticated;
grant execute on function public.portal_cities() to anon, authenticated;
grant execute on function public.submit_portal_inquiry(uuid, text, text, text) to anon, authenticated;
grant execute on function public.submit_inquiry(text, text, text, text, uuid) to anon, authenticated;

create index if not exists properties_portal_idx on public.properties (listing_kind, city, price) where is_public and status = 'available';

-- ---------------------------------------------------------------------------
-- Leads pushed in from portals and ad platforms
-- ---------------------------------------------------------------------------

create table public.lead_inbound_keys (
  org_id uuid primary key references public.organizations(id) on delete cascade,
  key text not null unique,
  created_at timestamptz not null default now()
);

alter table public.lead_inbound_keys enable row level security;
-- No policies: owners and managers read it through get_inbound_key().

-- The agency's key, created on first use. rotate => a new key (the old URL stops working).
create or replace function public.get_inbound_key(p_org uuid, p_rotate boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
begin
  if not public.has_org_role(p_org, array['owner', 'manager']) then
    raise exception 'Only owners and managers can see the lead import address.' using errcode = '42501';
  end if;
  v_key := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  if p_rotate then
    insert into public.lead_inbound_keys (org_id, key) values (p_org, v_key)
    on conflict (org_id) do update set key = excluded.key, created_at = now();
    return v_key;
  end if;
  insert into public.lead_inbound_keys (org_id, key) values (p_org, v_key) on conflict (org_id) do nothing;
  select k.key into v_key from public.lead_inbound_keys k where k.org_id = p_org;
  return v_key;
end;
$$;

revoke all on function public.get_inbound_key(uuid, boolean) from public, anon;
grant execute on function public.get_inbound_key(uuid, boolean) to authenticated;

-- Called by /api/inbound/<key> (anon). The key is the secret; unknown keys and bad data are rejected.
create or replace function public.inbound_lead(
  p_key text,
  p_name text,
  p_phone text,
  p_email text default null,
  p_message text default null,
  p_source text default 'other'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_source text := lower(btrim(coalesce(p_source, 'other')));
  v_label text;
begin
  select k.org_id into v_org from public.lead_inbound_keys k where k.key = p_key;
  if v_org is null or length(coalesce(p_key, '')) < 32 then
    raise exception 'Unknown lead import address' using errcode = '28000';
  end if;
  if v_source not in ('99acres', 'magicbricks', 'housing', 'nobroker', 'facebook', 'instagram', 'google', 'website', 'whatsapp', 'other') then
    v_source := 'other';
  end if;
  v_label := case v_source
    when '99acres' then '99acres lead'
    when 'magicbricks' then 'MagicBricks lead'
    when 'housing' then 'Housing.com lead'
    when 'nobroker' then 'NoBroker lead'
    when 'facebook' then 'Facebook lead'
    when 'instagram' then 'Instagram lead'
    when 'google' then 'Google lead'
    else 'Imported lead'
  end;
  return public.record_outside_lead(v_org, coalesce(nullif(btrim(p_name), ''), 'Unknown'), p_phone, p_email, p_message, null, v_source, v_label);
end;
$$;

revoke all on function public.inbound_lead(text, text, text, text, text, text) from public;
grant execute on function public.inbound_lead(text, text, text, text, text, text) to anon, authenticated;
