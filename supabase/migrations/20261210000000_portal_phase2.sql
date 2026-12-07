-- Portal phase 2: buyer accounts (shortlist, saved searches with email alerts, my enquiries), email to agents on
-- new enquiries, locality price trends and area reviews, new-project pages.
--
-- Email goes out from the database (pg_net + pg_cron) using a Resend API key kept in Supabase Vault under the
-- name 'resend_api_key'. Until that secret exists, emails wait in email_outbox and nothing is sent.

-- ---------------------------------------------------------------------------
-- Sign-up no longer creates an agency. Buyers on brix4.com never need one; the agent app calls
-- ensure_my_agency() on first visit (web dashboard and Android app).
-- ---------------------------------------------------------------------------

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
  elsif coalesce(meta ->> 'account_type', '') <> 'buyer' and nullif(btrim(meta ->> 'company_name'), '') is not null then
    -- Agent sign-up form (it asks for the agency name): create the agency straight away.
    perform public.create_default_org(new.id);
  end if;
  return new;
end;
$$;

-- The signed-in user's agency: accepts a pending invite, else creates one. Safe to call on every app start.
create or replace function public.ensure_my_agency()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  inv public.org_invites;
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select m.org_id into v_org from public.organization_members m where m.user_id = v_uid order by m.created_at limit 1;
  if v_org is not null then
    return v_org;
  end if;

  select i.* into inv
  from public.org_invites i
  join auth.users u on u.id = v_uid
  where i.email = lower(u.email) and i.accepted_at is null
  order by i.created_at desc
  limit 1;
  if inv.id is not null then
    insert into public.organization_members (org_id, user_id, role) values (inv.org_id, v_uid, inv.role)
    on conflict (org_id, user_id) do nothing;
    update public.org_invites set accepted_at = now(), accepted_by = v_uid where id = inv.id;
    return inv.org_id;
  end if;

  perform pg_advisory_xact_lock(hashtext(v_uid::text));
  select m.org_id into v_org from public.organization_members m where m.user_id = v_uid order by m.created_at limit 1;
  return coalesce(v_org, public.create_default_org(v_uid));
end;
$$;

-- ---------------------------------------------------------------------------
-- Buyer accounts
-- ---------------------------------------------------------------------------

create table public.buyer_shortlist (
  user_id uuid not null references auth.users(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, property_id)
);

create table public.buyer_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  query text not null check (length(query) <= 1000),
  label text not null check (length(label) between 1 and 200),
  filters jsonb not null default '{}'::jsonb,
  alerts boolean not null default true,
  seen_at timestamptz not null default now(),
  last_alerted_at timestamptz not null default now(),
  unsubscribe_token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(),
  unique (user_id, query)
);

create table public.buyer_enquiries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  property_id uuid references public.properties(id) on delete set null,
  title text not null,
  agency_name text not null,
  agency_phone text,
  agency_whatsapp text,
  message text,
  created_at timestamptz not null default now()
);
create index buyer_enquiries_user_idx on public.buyer_enquiries (user_id, created_at desc);

alter table public.buyer_shortlist enable row level security;
alter table public.buyer_searches enable row level security;
alter table public.buyer_enquiries enable row level security;

create policy "Buyers manage their shortlist" on public.buyer_shortlist
for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "Buyers manage their searches" on public.buyer_searches
for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "Buyers read their enquiries" on public.buyer_enquiries
for select to authenticated using (user_id = auth.uid());

grant select, insert, delete on public.buyer_shortlist to authenticated;
revoke update on public.buyer_searches from anon, authenticated;
grant select, insert, delete on public.buyer_searches to authenticated;
grant update (label, filters, alerts, seen_at) on public.buyer_searches to authenticated;
grant select on public.buyer_enquiries to authenticated;

-- Portal enquiries from a signed-in buyer are also kept in their "My enquiries".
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
  perform public.record_outside_lead(v_org, p_name, p_phone, null, p_message, p_property_id, 'website', 'Brix4 portal inquiry');
  if auth.uid() is not null then
    insert into public.buyer_enquiries (user_id, property_id, title, agency_name, agency_phone, agency_whatsapp, message)
    select auth.uid(), p_property_id, v_title, o.name, o.phone, coalesce(o.whatsapp_number, o.phone), nullif(left(btrim(coalesce(p_message, '')), 2000), '')
    from public.organizations o where o.id = v_org;
  end if;
end;
$$;

-- Unsubscribe link in alert emails (no sign-in needed).
create or replace function public.unsubscribe_search_alert(p_token uuid)
returns text
language sql
security definer
set search_path = ''
as $$
  update public.buyer_searches set alerts = false where unsubscribe_token = p_token returning label;
$$;

-- ---------------------------------------------------------------------------
-- Email outbox and sending (Resend through pg_net)
-- ---------------------------------------------------------------------------

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  to_email text not null,
  subject text not null,
  html text not null,
  kind text not null check (kind in ('new_enquiry', 'search_alert')),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  request_id bigint,
  attempts int not null default 0
);
create index email_outbox_pending_idx on public.email_outbox (created_at) where sent_at is null;
alter table public.email_outbox enable row level security;
-- No policies: only database functions touch it.

alter table public.profiles add column if not exists email_new_enquiries boolean not null default true;
grant update (email_new_enquiries) on public.profiles to authenticated;

create or replace function public.html_escape(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(replace(replace(replace(coalesce(p, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;');
$$;

create or replace function public.email_layout(p_body text, p_footer text default '')
returns text
language sql
immutable
set search_path = ''
as $$
  select '<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;color:#0f172a">'
    || '<p style="font-size:20px;font-weight:700;color:#1d3a8a;margin:0 0 16px">Brix4</p>'
    || p_body
    || '<p style="font-size:12px;color:#64748b;margin-top:28px;border-top:1px solid #e2e8f0;padding-top:12px">' || p_footer || '</p></div>';
$$;

-- Owners and managers of the agency hear about each new portal, website or import enquiry by email.
create or replace function public.queue_enquiry_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads;
  v_root text := 'https://agent.brix4.com';
begin
  if new.kind <> 'note' or new.created_by is not null then
    return new;
  end if;
  select * into v_lead from public.leads where id = new.lead_id;
  insert into public.email_outbox (to_email, subject, html, kind)
  select u.email,
    'New enquiry: ' || v_lead.full_name,
    public.email_layout(
      '<p style="font-size:16px;margin:0 0 8px"><b>' || public.html_escape(v_lead.full_name) || '</b> · ' || public.html_escape(v_lead.phone) || '</p>'
      || '<p style="margin:0 0 16px;color:#334155">' || public.html_escape(left(new.note, 600)) || '</p>'
      || '<a href="' || v_root || '/dashboard/leads/' || v_lead.id || '" style="display:inline-block;background:#1d3a8a;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">Open the lead</a>',
      'You get this because you are an owner or manager of this agency on Brix4. Turn these emails off in Settings.'
    ),
    'new_enquiry'
  from public.organization_members m
  join auth.users u on u.id = m.user_id
  join public.profiles pr on pr.id = m.user_id
  where m.org_id = new.org_id and m.role in ('owner', 'manager') and u.email is not null and pr.email_new_enquiries;
  return new;
end;
$$;

create trigger lead_interactions_enquiry_email
after insert on public.lead_interactions
for each row execute function public.queue_enquiry_email();

-- Daily: one email per saved search that has new matching homes since the last alert.
create or replace function public.queue_search_alerts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  s record;
  f jsonb;
  v_rows record;
  v_count int;
  v_items text;
  v_queued int := 0;
  v_root text := 'https://brix4.com';
begin
  for s in
    select b.*, u.email
    from public.buyer_searches b join auth.users u on u.id = b.user_id
    where b.alerts and u.email is not null and b.last_alerted_at < now() - interval '20 hours'
  loop
    f := s.filters;
    v_count := 0;
    v_items := '';
    for v_rows in
      select r.id, r.title, r.price, r.listing_kind, r.locality, r.city, r.total_count
      from public.portal_search(
        p_kind => f ->> 'kind', p_state => f ->> 'state', p_city => f ->> 'city', p_q => f ->> 'q', p_type => f ->> 'type',
        p_bhk => (f ->> 'bhk')::int, p_min => (f ->> 'min')::numeric, p_max => (f ->> 'max')::numeric, p_sort => 'newest', p_limit => 5,
        p_furnishing => f ->> 'furnishing', p_possession => f ->> 'possession',
        p_amenities => case when jsonb_typeof(f -> 'amenities') = 'array' and jsonb_array_length(f -> 'amenities') > 0
          then array(select jsonb_array_elements_text(f -> 'amenities')) end,
        p_verified => nullif((f ->> 'verified')::boolean, false), p_photos => nullif((f ->> 'photos')::boolean, false),
        p_pets => nullif((f ->> 'pets')::boolean, false), p_since => s.last_alerted_at, p_locality => f ->> 'locality'
      ) r
    loop
      v_count := v_rows.total_count;
      v_items := v_items || '<li style="margin:0 0 10px"><a href="' || v_root || '/property/' || v_rows.id || '" style="color:#1d3a8a;font-weight:600">'
        || public.html_escape(v_rows.title) || '</a><br><span style="color:#475569">'
        || public.html_escape(concat_ws(', ', v_rows.locality, v_rows.city)) || ' · ₹' || to_char(v_rows.price, 'FM99,99,99,99,999')
        || case when v_rows.listing_kind = 'rent' then '/month' else '' end || '</span></li>';
    end loop;

    if v_count > 0 then
      insert into public.email_outbox (to_email, subject, html, kind)
      values (
        s.email,
        v_count || ' new home' || case when v_count = 1 then '' else 's' end || ': ' || s.label,
        public.email_layout(
          '<p style="margin:0 0 12px">New on Brix4 for <b>' || public.html_escape(s.label) || '</b>:</p><ul style="padding-left:18px;margin:0 0 16px">' || v_items || '</ul>'
          || '<a href="' || v_root || '/explore' || public.html_escape(s.query) || '" style="display:inline-block;background:#1d3a8a;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">See all ' || v_count || '</a>',
          'You saved this search on brix4.com. <a href="' || v_root || '/account/unsubscribe?t=' || s.unsubscribe_token || '" style="color:#64748b">Stop these emails</a>'
        ),
        'search_alert'
      );
      v_queued := v_queued + 1;
    end if;
    update public.buyer_searches set last_alerted_at = now() where id = s.id;
  end loop;
  return v_queued;
end;
$$;

-- Sends up to 50 queued emails. Does nothing until pg_net is installed and Vault has 'resend_api_key'.
create or replace function public.send_queued_emails()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  e record;
  v_req bigint;
  v_sent int := 0;
begin
  if to_regprocedure('net.http_post(text, jsonb, jsonb, jsonb, integer)') is null then
    return 0;
  end if;
  begin
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v_key using 'resend_api_key';
  exception when others then
    return 0;
  end;
  if v_key is null then
    return 0;
  end if;

  for e in
    select * from public.email_outbox where sent_at is null and attempts < 5 order by created_at limit 50 for update skip locked
  loop
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 10000)'
      into v_req
      using 'https://api.resend.com/emails',
        jsonb_build_object('from', 'Brix4 <alerts@brix4.com>', 'to', jsonb_build_array(e.to_email), 'subject', e.subject, 'html', e.html),
        jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key);
    update public.email_outbox set sent_at = now(), request_id = v_req, attempts = attempts + 1 where id = e.id;
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end;
$$;

revoke all on function public.queue_search_alerts() from public, anon, authenticated;
revoke all on function public.send_queued_emails() from public, anon, authenticated;
revoke all on function public.queue_enquiry_email() from public, anon, authenticated;

-- Schedules (Supabase only; skipped where pg_cron or pg_net isn't available, e.g. local tests).
do $$
begin
  create extension if not exists pg_net;
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname in ('brix4-send-emails', 'brix4-search-alerts');
  perform cron.schedule('brix4-send-emails', '*/5 * * * *', 'select public.send_queued_emails()');
  -- 02:30 UTC = 8:00 in India.
  perform cron.schedule('brix4-search-alerts', '30 2 * * *', 'select public.queue_search_alerts()');
exception when others then
  raise notice 'Email schedules not created: %', sqlerrm;
end;
$$;

-- ---------------------------------------------------------------------------
-- Locality insights: price trend and area reviews
-- ---------------------------------------------------------------------------

-- Monthly typical (median) prices for the last 24 months, from listings added that month (any status except
-- draft/withdrawn). A month with fewer than 3 listings shows no figure, so no single private listing is revealed.
create or replace function public.portal_locality_trend(p_city text, p_locality text default null)
returns table (month date, sale_price_per_sqft numeric, median_rent numeric, sale_listings bigint, rent_listings bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with base as (
    select date_trunc('month', p.created_at)::date as m, p.listing_kind, p.price, p.area_sqft
    from public.properties p
    where lower(btrim(p.city)) = lower(btrim(p_city))
      and (p_locality is null or lower(btrim(p.locality)) = lower(btrim(p_locality)))
      and p.status not in ('draft', 'withdrawn')
      and p.created_at >= date_trunc('month', now()) - interval '23 months'
      and public.org_is_live(p.org_id)
  )
  select m,
    case when count(*) filter (where listing_kind = 'sale' and area_sqft > 0) >= 3 then
      round(percentile_cont(0.5) within group (order by price / nullif(area_sqft, 0)) filter (where listing_kind = 'sale' and area_sqft > 0)::numeric) end,
    case when count(*) filter (where listing_kind = 'rent') >= 3 then
      round(percentile_cont(0.5) within group (order by price) filter (where listing_kind = 'rent')::numeric) end,
    count(*) filter (where listing_kind = 'sale'),
    count(*) filter (where listing_kind = 'rent')
  from base
  group by m
  order by m;
$$;

create table public.locality_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  city_key text not null,
  locality_key text not null,
  reviewer_name text not null check (length(reviewer_name) between 1 and 80),
  rating int not null check (rating between 1 and 5),
  connectivity int check (connectivity between 1 and 5),
  safety int check (safety between 1 and 5),
  amenities int check (amenities between 1 and 5),
  lives_here boolean not null default false,
  comment text check (comment is null or length(comment) <= 1000),
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, city_key, locality_key)
);
alter table public.locality_reviews enable row level security;
create policy "Reviewers read their own locality reviews" on public.locality_reviews
for select to authenticated using (user_id = auth.uid());
grant select on public.locality_reviews to authenticated;

create or replace function public.submit_locality_review(
  p_city text, p_locality text, p_name text, p_rating int,
  p_connectivity int default null, p_safety int default null, p_amenities int default null,
  p_lives_here boolean default false, p_comment text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_city text := lower(btrim(coalesce(p_city, '')));
  v_loc text := lower(btrim(coalesce(p_locality, '')));
begin
  if auth.uid() is null then
    raise exception 'Sign in to review a locality' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.properties p
    where p.is_public and lower(btrim(p.city)) = v_city and lower(btrim(p.locality)) = v_loc
  ) then
    raise exception 'Unknown locality';
  end if;
  insert into public.locality_reviews (user_id, city_key, locality_key, reviewer_name, rating, connectivity, safety, amenities, lives_here, comment)
  values (auth.uid(), v_city, v_loc, btrim(p_name), p_rating, p_connectivity, p_safety, p_amenities, coalesce(p_lives_here, false),
    nullif(left(btrim(coalesce(p_comment, '')), 1000), ''))
  on conflict (user_id, city_key, locality_key) do update set
    reviewer_name = excluded.reviewer_name, rating = excluded.rating, connectivity = excluded.connectivity, safety = excluded.safety,
    amenities = excluded.amenities, lives_here = excluded.lives_here, comment = excluded.comment, updated_at = now(), hidden_at = null;
end;
$$;

-- Summary plus the latest reviews; names shown as "First L.".
create or replace function public.portal_locality_reviews(p_city text, p_locality text, p_limit int default 20)
returns table (
  rating int, connectivity int, safety int, amenities int, lives_here boolean, comment text, reviewer text, created_at timestamptz,
  avg_rating numeric, avg_connectivity numeric, avg_safety numeric, avg_amenities numeric, total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with r as (
    select * from public.locality_reviews
    where city_key = lower(btrim(p_city)) and locality_key = lower(btrim(p_locality)) and hidden_at is null
  )
  select r.rating, r.connectivity, r.safety, r.amenities, r.lives_here, r.comment,
    split_part(r.reviewer_name, ' ', 1) || coalesce(' ' || nullif(left(split_part(r.reviewer_name, ' ', 2), 1), '') || '.', ''),
    r.created_at,
    round(avg(r.rating) over (), 1), round(avg(r.connectivity) over (), 1), round(avg(r.safety) over (), 1), round(avg(r.amenities) over (), 1),
    count(*) over ()
  from r
  order by r.updated_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

create or replace function public.admin_locality_reviews()
returns table (id uuid, city text, locality text, rating int, reviewer_name text, comment text, hidden boolean, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();
  return query
  select r.id, initcap(r.city_key), initcap(r.locality_key), r.rating, r.reviewer_name, r.comment, r.hidden_at is not null, r.created_at
  from public.locality_reviews r order by r.created_at desc limit 500;
end;
$$;

create or replace function public.admin_hide_locality_review(p_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();
  update public.locality_reviews set hidden_at = case when p_hidden then now() end where id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- New projects
-- ---------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(name) between 1 and 160),
  builder text check (builder is null or length(builder) <= 160),
  city text not null check (length(city) between 1 and 80),
  state text,
  locality text check (locality is null or length(locality) <= 120),
  rera_number text check (rera_number is null or length(rera_number) <= 80),
  stage text not null default 'under_construction' check (stage in ('upcoming', 'under_construction', 'ready')),
  possession_date date,
  description text check (description is null or length(description) <= 5000),
  amenities text[] not null default '{}',
  -- [{ "bhk": 2, "area_min": 1100, "area_max": 1250, "price_min": 8500000, "price_max": 9800000 }]
  unit_types jsonb not null default '[]'::jsonb check (jsonb_typeof(unit_types) = 'array' and jsonb_array_length(unit_types) <= 20),
  total_units int check (total_units is null or total_units between 1 and 100000),
  land_acres numeric(10, 2) check (land_acres is null or land_acres > 0),
  hero_image_url text,
  media_urls text[] not null default '{}',
  brochure_url text check (brochure_url is null or brochure_url ~ '^https://'),
  video_url text check (video_url is null or video_url ~ '^https://'),
  latitude double precision,
  longitude double precision,
  is_public boolean not null default true,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id)
);
create index projects_org_idx on public.projects (org_id);
create index projects_city_idx on public.projects (lower(city)) where is_public;

create trigger projects_set_updated_at
before update on public.projects
for each row execute function public.set_updated_at();

alter table public.projects enable row level security;

create policy "Members read projects" on public.projects
for select to authenticated using (public.is_org_member(org_id));
create policy "Members add projects" on public.projects
for insert to authenticated with check (public.is_org_member(org_id));
create policy "Members edit projects" on public.projects
for update to authenticated using (public.is_org_member(org_id)) with check (public.is_org_member(org_id));
create policy "Owners and managers delete projects" on public.projects
for delete to authenticated using (public.has_org_role(org_id, array['owner', 'manager']));

grant select, insert, update, delete on public.projects to authenticated;

alter table public.properties add column if not exists project_id uuid;
alter table public.properties drop constraint if exists properties_project_fkey;
alter table public.properties
  add constraint properties_project_fkey foreign key (project_id, org_id)
  references public.projects (id, org_id) on delete set null (project_id);
create index if not exists properties_project_idx on public.properties (project_id) where project_id is not null;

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
  select j.id, j.name, j.builder, j.city, j.state, j.locality, j.rera_number, j.stage, j.possession_date, j.description, j.amenities,
    j.unit_types, j.total_units, j.land_acres, j.hero_image_url, j.media_urls, j.brochure_url, j.video_url, j.latitude, j.longitude,
    j.updated_at, o.name, o.slug, o.phone, coalesce(o.whatsapp_number, o.phone), o.verified_at is not null,
    array(select p.id from public.properties p where p.project_id = j.id and p.is_public and p.status = 'available' order by p.price limit 60)
  from public.projects j
  join public.organizations o on o.id = j.org_id
  where j.id = p_id and j.is_public and public.org_is_live(j.org_id);
$$;

create or replace function public.portal_projects(p_city text default null, p_locality text default null, p_limit int default 24)
returns table (
  id uuid, name text, builder text, city text, locality text, stage text, possession_date date, hero_image_url text,
  price_min numeric, price_max numeric, bhks int[], agency_name text, listings bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select j.id, j.name, j.builder, j.city, j.locality, j.stage, j.possession_date, j.hero_image_url,
    (select min((u ->> 'price_min')::numeric) from jsonb_array_elements(j.unit_types) u),
    (select max(coalesce((u ->> 'price_max')::numeric, (u ->> 'price_min')::numeric)) from jsonb_array_elements(j.unit_types) u),
    array(select distinct (u ->> 'bhk')::int from jsonb_array_elements(j.unit_types) u where u ? 'bhk' order by 1),
    o.name,
    (select count(*) from public.properties p where p.project_id = j.id and p.is_public and p.status = 'available')
  from public.projects j
  join public.organizations o on o.id = j.org_id
  where j.is_public and public.org_is_live(j.org_id)
    and (p_city is null or lower(j.city) = lower(btrim(p_city)))
    and (p_locality is null or lower(btrim(j.locality)) = lower(btrim(p_locality)))
  order by j.updated_at desc
  limit least(greatest(coalesce(p_limit, 24), 1), 100);
$$;

-- Sitemap gains project pages.
drop function if exists public.portal_sitemap();
create function public.portal_sitemap()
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
  union all
  select 'project', j.id::text, j.name, j.updated_at from public.projects j where j.is_public and public.org_is_live(j.org_id)
  limit 45000;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

do $$
declare f text;
begin
  foreach f in array array[
    'portal_locality_trend(text, text)', 'portal_locality_reviews(text, text, int)', 'portal_project(uuid)',
    'portal_projects(text, text, int)', 'portal_sitemap()', 'unsubscribe_search_alert(uuid)', 'submit_portal_inquiry(uuid, text, text, text)'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  foreach f in array array[
    'ensure_my_agency()', 'submit_locality_review(text, text, text, int, int, int, int, boolean, text)',
    'admin_locality_reviews()', 'admin_hide_locality_review(uuid, boolean)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
