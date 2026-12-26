-- Brix4 ads: agencies and builders advertise a listing, project or their agency to people searching a city.
--   review -> approved (Brix4 staff) -> running (paid, or the free first ad) ; or rejected / stopped by staff.
-- Staff approve before anyone pays, so a refused ad never needs a refund. Ads are chosen by the searched city, buy or
-- rent, and property filters only; nothing about the person is used.

-- ---------------------------------------------------------------------------
-- Prices (staff edit them in admin, Prices and plans)
-- ---------------------------------------------------------------------------

alter table public.billing_products drop constraint billing_products_kind_check;
alter table public.billing_products add constraint billing_products_kind_check check (kind in ('plan', 'featured', 'ad'));
insert into public.billing_products (code, kind, plan, label, price_paise, duration_days, sort) values
  ('ad_week', 'ad', null, 'Ad on Brix4, 1 week in one city', 9900, 7, 60),
  ('ad_month', 'ad', null, 'Ad on Brix4, 4 weeks in one city', 29900, 28, 61)
on conflict (code) do nothing;

-- ---------------------------------------------------------------------------
-- Tables. Nobody writes them directly; everything goes through the functions below.
-- ---------------------------------------------------------------------------

create table public.ads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  target_kind text not null check (target_kind in ('property', 'project', 'agency')),
  target_id uuid not null,
  city text not null check (length(city) between 2 and 80),
  listing_kind text check (listing_kind in ('sale', 'rent')),   -- null = people looking to buy or to rent
  product_code text not null references public.billing_products(code),
  is_free boolean not null default false,
  status text not null default 'review' check (status in ('review', 'approved', 'running', 'rejected', 'stopped')),
  staff_note text check (length(staff_note) <= 300),
  starts_at timestamptz,
  ends_at timestamptz,
  told_at timestamptz,                                          -- when the "your ad has ended" note went out
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (status <> 'running' or ends_at is not null)
);
create index ads_org_idx on public.ads (org_id, created_at desc);
create index ads_running_idx on public.ads (lower(city)) where status = 'running';
-- One free ad per agency. A rejected one doesn't use it up.
create unique index ads_one_free_idx on public.ads (org_id) where is_free and status <> 'rejected';

create table public.ad_days (
  ad_id uuid not null references public.ads(id) on delete cascade,
  day date not null,
  views int not null default 0,
  taps int not null default 0,
  primary key (ad_id, day)
);

-- Who tapped, so a later enquiry can be counted for the ad. Advertisers see only the totals.
create table public.ad_taps (
  ad_id uuid not null references public.ads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  tapped_at timestamptz not null default now(),
  primary key (ad_id, user_id)
);
create index ad_taps_user_idx on public.ad_taps (user_id, tapped_at desc);

create table public.ad_leads (
  ad_id uuid not null references public.ads(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (ad_id, lead_id)
);
create index ad_leads_lead_idx on public.ad_leads (lead_id);

alter table public.ads enable row level security;
alter table public.ad_days enable row level security;
alter table public.ad_taps enable row level security;
alter table public.ad_leads enable row level security;
revoke all on public.ads, public.ad_days, public.ad_taps, public.ad_leads from anon, authenticated;

alter table public.payment_orders add column ad_id uuid references public.ads(id) on delete set null;
create index payment_orders_ad_idx on public.payment_orders (ad_id) where ad_id is not null;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('enquiry', 'visit_booked', 'lead_assigned', 'message', 'rental_renewal', 'new_homes', 'listing_check', 'ad'));

-- ---------------------------------------------------------------------------
-- The advertiser
-- ---------------------------------------------------------------------------

create or replace function public.create_ad(
  p_org uuid, p_target_kind text, p_target uuid, p_city text, p_listing_kind text, p_product text, p_free boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_title text;
  v_target_org uuid;
  v_kind text := p_listing_kind;
  v_city text := btrim(coalesce(p_city, ''));
  v_product text := case when p_free then 'ad_week' else p_product end;  -- the free ad is always one week
begin
  if not public.has_org_role(p_org, array['owner', 'manager']) then
    raise exception 'Only owners and managers can advertise' using errcode = '42501';
  end if;
  perform 1 from public.organizations o where o.id = p_org and o.kind = 'agency' for update; -- one at a time per agency
  if not found then
    raise exception 'Ads are for agencies and builders';
  end if;
  select t.org_id, t.title into v_target_org, v_title from public.portal_target(p_target_kind, p_target) t;
  if v_target_org is distinct from p_org then
    raise exception 'Pick something of yours that is live on Brix4';
  end if;
  if p_target_kind = 'agency' and exists (select 1 from public.organizations o where o.id = p_org and o.slug is null) then
    raise exception 'Pick your site address in Settings first';
  end if;
  if length(v_city) not between 2 and 80 then
    raise exception 'Pick a city';
  end if;
  if p_target_kind = 'property' then
    select p.listing_kind into v_kind from public.properties p where p.id = p_target;
  elsif p_target_kind = 'project' then
    v_kind := 'sale';
  end if;
  if not exists (select 1 from public.billing_products b where b.code = v_product and b.kind = 'ad' and b.active) then
    raise exception 'Ads are not on sale right now';
  end if;
  if p_free and exists (select 1 from public.ads a where a.org_id = p_org and a.is_free and a.status <> 'rejected') then
    raise exception 'Your free ad is already used';
  end if;
  if exists (
    select 1 from public.ads a
    where a.org_id = p_org and a.target_kind = p_target_kind and a.target_id = p_target and lower(a.city) = lower(v_city)
      and (a.status in ('review', 'approved') or (a.status = 'running' and a.ends_at > now()))
  ) then
    raise exception 'You already have this ad in %', v_city;
  end if;
  if (select count(*) from public.ads a where a.org_id = p_org and a.status = 'review') >= 10 then
    raise exception 'You have 10 ads waiting for approval. Add more once they are checked';
  end if;
  insert into public.ads (org_id, target_kind, target_id, city, listing_kind, product_code, is_free)
  values (p_org, p_target_kind, p_target, v_city, v_kind, v_product, coalesce(p_free, false))
  returning id into v_id;
  insert into public.notifications (user_id, kind, title, body, link)
  select s.user_id, 'ad', 'New ad to check', left(v_title, 200) || ' · ' || v_city, 'https://agent.brix4.com/dashboard/admin/ads'
  from public.platform_admins s;
  return v_id;
end;
$$;

-- Take back an ad that hasn't run or been paid for.
create or replace function public.withdraw_ad(p_ad uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.ads a
  where a.id = p_ad and a.status in ('review', 'approved', 'rejected') and public.has_org_role(a.org_id, array['owner', 'manager'])
    and not exists (select 1 from public.payment_orders o where o.ad_id = a.id); -- a payment may still be on its way
  if not found then
    raise exception 'This ad can''t be removed';
  end if;
end;
$$;

-- Ads with their totals. Internal: org_ads and admin_ads decide who may ask.
create or replace function public.ad_rows(p_org uuid)
returns table (
  id uuid, org_id uuid, org_name text, target_kind text, target_id uuid, slug text, title text, live boolean, city text, listing_kind text,
  product_code text, is_free boolean, status text, staff_note text, starts_at timestamptz, ends_at timestamptz, created_at timestamptz,
  views bigint, taps bigint, leads bigint, paid_paise bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.org_id, o.name, a.target_kind, a.target_id, o.slug,
    coalesce(case a.target_kind
      when 'property' then (select p.title from public.properties p where p.id = a.target_id)
      when 'project' then (select j.name from public.projects j where j.id = a.target_id)
      else o.name end, 'Removed'),
    (select t.org_id from public.portal_target(a.target_kind, a.target_id) t) is not null,
    a.city, a.listing_kind, a.product_code, a.is_free, a.status, a.staff_note, a.starts_at, a.ends_at, a.created_at,
    coalesce((select sum(d.views) from public.ad_days d where d.ad_id = a.id), 0),
    coalesce((select sum(d.taps) from public.ad_days d where d.ad_id = a.id), 0),
    (select count(*) from public.ad_leads l where l.ad_id = a.id),
    coalesce((select sum(y.amount_paise) from public.payment_orders y where y.ad_id = a.id and y.status = 'paid'), 0)
  from public.ads a join public.organizations o on o.id = a.org_id
  where p_org is null or a.org_id = p_org
  order by (a.status = 'review') desc, a.created_at desc
  limit 500;
$$;

create or replace function public.org_ads(p_org uuid)
returns table (
  id uuid, target_kind text, target_id uuid, title text, live boolean, city text, listing_kind text,
  product_code text, is_free boolean, status text, staff_note text, starts_at timestamptz, ends_at timestamptz, created_at timestamptz,
  views bigint, taps bigint, leads bigint, paid_paise bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.target_kind, r.target_id, r.title, r.live, r.city, r.listing_kind, r.product_code, r.is_free, r.status, r.staff_note,
    r.starts_at, r.ends_at, r.created_at, r.views, r.taps, r.leads, r.paid_paise
  from public.ad_rows(p_org) r
  where p_org is not null and public.has_org_role(p_org, array['owner', 'manager']);
$$;

-- ---------------------------------------------------------------------------
-- Brix4 staff
-- ---------------------------------------------------------------------------

create or replace function public.admin_ads()
returns table (
  id uuid, org_id uuid, org_name text, target_kind text, target_id uuid, slug text, title text, live boolean, city text, listing_kind text,
  product_code text, is_free boolean, status text, staff_note text, starts_at timestamptz, ends_at timestamptz, created_at timestamptz,
  views bigint, taps bigint, leads bigint, paid_paise bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();
  return query select * from public.ad_rows(null);
end;
$$;

create or replace function public.admin_review_ad(p_ad uuid, p_action text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.ads;
  v_days int;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 300), '');
  v_head text;
  v_body text;
begin
  perform public.assert_platform_admin();
  select * into a from public.ads where id = p_ad for update;
  if p_action in ('approve', 'reject') and a.status = 'review' then
    if p_action = 'reject' then
      if v_note is null then
        raise exception 'Say why, so they can fix it';
      end if;
      update public.ads set status = 'rejected', staff_note = v_note where id = a.id;
      v_head := 'Your ad was not approved';
      v_body := v_note;
    elsif a.is_free then
      select b.duration_days into v_days from public.billing_products b where b.code = a.product_code;
      update public.ads set status = 'running', starts_at = now(), ends_at = now() + make_interval(days => v_days) where id = a.id;
      v_head := 'Your free ad is running';
      v_body := 'People searching in ' || a.city || ' can see it for ' || v_days || ' days.';
    else
      update public.ads set status = 'approved' where id = a.id;
      v_head := 'Your ad is approved';
      v_body := 'Open Brix4 ads on agent.brix4.com to start it in ' || a.city || '.';
    end if;
  elsif p_action = 'stop' and a.status in ('approved', 'running') then
    if v_note is null then
      raise exception 'Say why, so they know';
    end if;
    update public.ads set status = 'stopped', staff_note = v_note where id = a.id;
    v_head := 'Your ad was stopped';
    v_body := v_note;
  else
    raise exception 'That can''t be done to this ad any more';
  end if;
  perform public.notify_org(a.org_id, a.created_by, 'ad', v_head, v_body, public.org_link(a.org_id, '/dashboard/ads'));
end;
$$;

-- ---------------------------------------------------------------------------
-- Paying: as in 20261211000000, plus ads (p_property is the ad)
-- ---------------------------------------------------------------------------

create or replace function public.record_payment_order(
  p_razorpay_order_id text, p_org uuid, p_product text, p_property uuid, p_amount_paise int, p_sig text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text := public.app_secret('razorpay_key_secret');
  v_product public.billing_products;
begin
  if v_secret is null then
    raise exception 'Online payment is not set up yet';
  end if;
  if public.hmac_sha256_hex(concat_ws('|', p_razorpay_order_id, p_org, p_product, coalesce(p_property::text, ''), p_amount_paise), v_secret) <> lower(coalesce(p_sig, '')) then
    raise exception 'Payment could not be verified' using errcode = '42501';
  end if;
  select * into v_product from public.billing_products where code = p_product and active;
  if v_product.code is null or v_product.price_paise <> p_amount_paise then
    raise exception 'Unknown product or price';
  end if;
  if v_product.kind = 'plan' and exists (select 1 from public.organizations o where o.id = p_org and o.kind = 'owner') then
    raise exception 'Plans are for agencies';
  end if;
  if not public.has_org_role(p_org, case when v_product.kind = 'plan' then array['owner'] else array['owner', 'manager'] end) then
    raise exception 'Only the agency owner can buy a plan' using errcode = '42501';
  end if;
  if v_product.kind = 'featured' and not exists (
    select 1 from public.properties p where p.id = p_property and p.org_id = p_org and p.is_public and p.status = 'available'
  ) then
    raise exception 'Pick a live listing to feature';
  end if;
  if v_product.kind = 'ad' and not exists (
    select 1 from public.ads a
    where a.id = p_property and a.org_id = p_org and a.status in ('approved', 'running')
      and (select t.org_id from public.portal_target(a.target_kind, a.target_id) t) = p_org
  ) then
    raise exception 'Only an approved ad for something live on Brix4 can be paid for';
  end if;
  insert into public.payment_orders (org_id, product_code, property_id, ad_id, amount_paise, razorpay_order_id)
  values (p_org, p_product, case when v_product.kind = 'featured' then p_property end, case when v_product.kind = 'ad' then p_property end,
    p_amount_paise, p_razorpay_order_id);
end;
$$;

create or replace function public.apply_payment(p_razorpay_order_id text, p_payment_id text, p_amount_paise int default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.payment_orders;
  v_product public.billing_products;
  v_months int;
begin
  select * into o from public.payment_orders where razorpay_order_id = p_razorpay_order_id for update;
  if o.id is null then
    return false;
  end if;
  if o.status = 'paid' then
    return true;
  end if;
  if p_amount_paise is not null and p_amount_paise < o.amount_paise then
    return false;
  end if;
  select * into v_product from public.billing_products where code = o.product_code;
  update public.payment_orders set status = 'paid', razorpay_payment_id = p_payment_id, paid_at = now() where id = o.id;

  if v_product.kind = 'plan' then
    v_months := greatest(1, round(v_product.duration_days / 30.0)::int);
    update public.organizations org set
      plan_ends_at = case when org.plan = v_product.plan and org.plan_ends_at > now() then org.plan_ends_at else now() end
        + make_interval(days => v_product.duration_days),
      plan = v_product.plan,
      subscription_status = 'active',
      featured_credits = org.featured_credits + coalesce((select l.featured_credits from public.plan_limits l where l.plan = v_product.plan), 0) * v_months
    where org.id = o.org_id;
  elsif v_product.kind = 'ad' then
    -- Starts now, or adds time to a running ad. If staff stopped it in the meantime, admin shows the payment to give back.
    update public.ads a set status = 'running', product_code = o.product_code, told_at = null,
      starts_at = coalesce(a.starts_at, now()),
      ends_at = greatest(coalesce(a.ends_at, now()), now()) + make_interval(days => v_product.duration_days)
    where a.id = o.ad_id and a.status in ('approved', 'running');
  else
    update public.properties set featured_until = greatest(coalesce(featured_until, now()), now()) + make_interval(days => v_product.duration_days)
    where id = o.property_id;
  end if;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Showing ads and counting
-- ---------------------------------------------------------------------------

-- Running ads for a search, in random order so advertisers in the same city take turns.
create or replace function public.portal_ads(
  p_city text, p_kind text default null, p_type text default null, p_bhk int default null, p_min numeric default null, p_max numeric default null,
  p_exclude uuid default null, p_limit int default 1
)
returns table (
  ad_id uuid, target_kind text, target_id uuid, slug text, title text, place text, image_url text, price numeric,
  listing_kind text, property_type text, bedrooms int, agency_name text
)
language sql
volatile
security definer
set search_path = ''
as $$
  select a.id, a.target_kind, a.target_id, o.slug, coalesce(p.title, j.name, o.name),
    nullif(concat_ws(', ', coalesce(p.locality, j.locality), coalesce(p.city, j.city, o.city)), ''),
    case a.target_kind when 'property' then coalesce(p.hero_image_url, p.media_urls[1]) when 'project' then coalesce(j.hero_image_url, j.media_urls[1]) else o.logo_url end,
    coalesce(p.price, (select min((u ->> 'price_min')::numeric) from jsonb_array_elements(j.unit_types) u)),
    a.listing_kind, p.property_type, p.bedrooms, o.name
  from public.ads a
  join public.organizations o on o.id = a.org_id
  left join public.properties p on a.target_kind = 'property' and p.id = a.target_id
  left join public.projects j on a.target_kind = 'project' and j.id = a.target_id
  where a.status = 'running' and a.ends_at > now()
    and lower(a.city) = lower(btrim(p_city))
    and (p_kind is null or a.listing_kind is null or a.listing_kind = p_kind)
    -- A listing's ad must fit the search like any other result.
    and (p.id is null or (
      (p_type is null or p.property_type = p_type or (p_type = 'shared_living' and p.property_type in ('pg_hostel', 'shared_room')))
      and (p_bhk is null or (case when p_bhk >= 4 then p.bedrooms >= 4 else p.bedrooms = p_bhk end))
      and (p_min is null or p.price >= p_min) and (p_max is null or p.price <= p_max)))
    and a.target_id is distinct from p_exclude
    and (a.target_kind <> 'agency' or o.slug is not null)
    and (select t.org_id from public.portal_target(a.target_kind, a.target_id) t) = a.org_id
  order by random()
  limit least(greatest(coalesce(p_limit, 1), 1), 3);
$$;

-- shortcut: one row per ad and day; move to batched counting when an ad gets thousands of views an hour.
create or replace function public.count_ad(p_ad uuid, p_views int, p_taps int)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.ad_days (ad_id, day, views, taps)
  select a.id, (now() at time zone 'Asia/Kolkata')::date, p_views, p_taps
  from public.ads a
  where a.id = p_ad and a.status = 'running' and a.ends_at > now()
    -- The advertiser's own team doesn't count.
    and not exists (select 1 from public.organization_members m where m.org_id = a.org_id and m.user_id = auth.uid())
  on conflict (ad_id, day) do update set views = public.ad_days.views + excluded.views, taps = public.ad_days.taps + excluded.taps;
$$;

create or replace function public.ad_seen(p_ad uuid)
returns void language sql security definer set search_path = '' as $$ select public.count_ad(p_ad, 1, 0) $$;

-- p_count is false when the same tap is only being linked to an account after signing in.
create or replace function public.ad_tapped(p_ad uuid, p_count boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_count then
    perform public.count_ad(p_ad, 0, 1);
  end if;
  if auth.uid() is not null then
    insert into public.ad_taps (ad_id, user_id)
    select a.id, auth.uid() from public.ads a
    where a.id = p_ad and a.status = 'running'
      and not exists (select 1 from public.organization_members m where m.org_id = a.org_id and m.user_id = auth.uid())
    on conflict (ad_id, user_id) do update set tapped_at = now();
  end if;
end;
$$;

-- An enquiry to the advertiser within 7 days of a tap counts as the ad's lead, and its note says so.
create or replace function public.credit_ad()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ad uuid;
begin
  select t.ad_id into v_ad
  from public.ad_taps t join public.ads a on a.id = t.ad_id
  where t.user_id = auth.uid() and a.org_id = new.org_id and t.tapped_at > now() - interval '7 days'
  order by t.tapped_at desc limit 1;
  if v_ad is not null then
    insert into public.ad_leads (ad_id, lead_id) values (v_ad, new.lead_id) on conflict do nothing;
    new.note := 'From your Brix4 ad. ' || coalesce(new.note, '');
  end if;
  return new;
end;
$$;
create trigger lead_interactions_credit_ad
before insert on public.lead_interactions
for each row when (new.kind = 'note' and new.created_by is null)
execute function public.credit_ad();

-- Daily: tell advertisers how a finished ad did.
create or replace function public.queue_ad_reports()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  n int := 0;
begin
  for r in
    update public.ads a set told_at = now()
    where a.status = 'running' and a.ends_at <= now() and a.told_at is null
    returning a.id, a.org_id, a.created_by, a.city
  loop
    perform public.notify_org(r.org_id, r.created_by, 'ad', 'Your ad in ' || r.city || ' has ended',
      (select x.views || ' views, ' || x.taps || ' taps, ' || x.leads || ' leads. You can run it again any time.' from public.ad_rows(r.org_id) x where x.id = r.id),
      public.org_link(r.org_id, '/dashboard/ads'));
    n := n + 1;
  end loop;
  return n;
end;
$$;

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'brix4-ad-reports';
  perform cron.schedule('brix4-ad-reports', '30 3 * * *', 'select public.queue_ad_reports()');
exception when others then
  raise notice 'Schedule not created: %', sqlerrm;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on function public.ad_rows(uuid), public.count_ad(uuid, int, int), public.credit_ad(), public.queue_ad_reports(),
  public.apply_payment(text, text, int) from public, anon, authenticated;
revoke all on function public.create_ad(uuid, text, uuid, text, text, text, boolean), public.withdraw_ad(uuid), public.org_ads(uuid),
  public.admin_ads(), public.admin_review_ad(uuid, text, text) from public, anon;
grant execute on function public.create_ad(uuid, text, uuid, text, text, text, boolean), public.withdraw_ad(uuid), public.org_ads(uuid),
  public.admin_ads(), public.admin_review_ad(uuid, text, text) to authenticated;
revoke all on function public.portal_ads(text, text, text, int, numeric, numeric, uuid, int), public.ad_seen(uuid), public.ad_tapped(uuid, boolean) from public;
grant execute on function public.portal_ads(text, text, text, int, numeric, numeric, uuid, int), public.ad_seen(uuid), public.ad_tapped(uuid, boolean) to anon, authenticated;
