-- Phase 3: paid plans and featured listings (Razorpay), owner listings on brix4.com, WhatsApp alerts (off until set up).
--
-- Secrets live in Supabase Vault, never in the app's database code:
--   razorpay_key_secret      Razorpay API key secret (also in Vercel as RAZORPAY_KEY_SECRET, to create orders)
--   razorpay_webhook_secret  the secret set on the Razorpay webhook
--   whatsapp_token           Meta WhatsApp Cloud API token
--   whatsapp_phone_number_id the WhatsApp sender's phone number id
-- Payments are verified here (HMAC with the Vault secret), so a browser can't grant itself a plan.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- A Vault secret by name, or null when Vault or the secret is missing.
create or replace function public.app_secret(p_name text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v text;
begin
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v using p_name;
  return v;
exception when others then
  return null;
end;
$$;
revoke all on function public.app_secret(text) from public, anon, authenticated;

-- HMAC-SHA256 as hex. pgcrypto lives in "extensions" on Supabase and in "public" elsewhere.
create or replace function public.hmac_sha256_hex(p_data text, p_key text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v bytea;
begin
  if to_regprocedure('extensions.hmac(text, text, text)') is not null then
    execute 'select extensions.hmac($1, $2, ''sha256'')' into v using p_data, p_key;
  else
    execute 'select public.hmac($1, $2, ''sha256'')' into v using p_data, p_key;
  end if;
  return encode(v, 'hex');
end;
$$;
revoke all on function public.hmac_sha256_hex(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Organizations: agency or private owner, featured credits. Users can't set staff/billing fields on insert.
-- ---------------------------------------------------------------------------

alter table public.organizations
  add column if not exists kind text not null default 'agency' check (kind in ('agency', 'owner')),
  add column if not exists featured_credits int not null default 0 check (featured_credits >= 0);

create or replace function public.guard_new_org()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_platform_admin() then
    new.plan := 'pilot';
    new.subscription_status := 'trial';
    new.plan_ends_at := null;
    new.verified_at := null;
    new.admin_notes := null;
    new.featured_credits := 0;
    new.kind := 'agency';
  end if;
  return new;
end;
$$;
drop trigger if exists organizations_guard_new on public.organizations;
create trigger organizations_guard_new
before insert on public.organizations
for each row execute function public.guard_new_org();

-- The agent app only uses agency memberships; an owner account is separate.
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
  select m.org_id into v_org
  from public.organization_members m join public.organizations o on o.id = m.org_id
  where m.user_id = v_uid and o.kind = 'agency'
  order by m.created_at limit 1;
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
  select m.org_id into v_org
  from public.organization_members m join public.organizations o on o.id = m.org_id
  where m.user_id = v_uid and o.kind = 'agency'
  order by m.created_at limit 1;
  return coalesce(v_org, public.create_default_org(v_uid));
end;
$$;

-- A property owner's own account for posting on brix4.com (free, up to 3 live listings).
create or replace function public.ensure_owner_account(p_name text default null, p_phone text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_name text := nullif(left(btrim(coalesce(p_name, '')), 120), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if v_phone is not null and length(regexp_replace(v_phone, '\D', '', 'g')) < 10 then
    raise exception 'Enter a valid mobile number';
  end if;
  perform pg_advisory_xact_lock(hashtext('owner' || v_uid::text));
  select m.org_id into v_org
  from public.organization_members m join public.organizations o on o.id = m.org_id
  where m.user_id = v_uid and o.kind = 'owner' limit 1;
  if v_org is null then
    if v_phone is null then
      raise exception 'Enter your mobile number';
    end if;
    insert into public.organizations (name, created_by, kind, phone, whatsapp_number)
    values (coalesce(v_name, (select coalesce(pr.full_name, 'Owner') from public.profiles pr where pr.id = v_uid), 'Owner'), v_uid, 'owner', v_phone, v_phone)
    returning id into v_org;
    insert into public.organization_members (org_id, user_id, role) values (v_org, v_uid, 'owner') on conflict (org_id, user_id) do nothing;
  elsif v_name is not null or v_phone is not null then
    update public.organizations set name = coalesce(v_name, name), phone = coalesce(v_phone, phone), whatsapp_number = coalesce(v_phone, whatsapp_number)
    where id = v_org;
  end if;
  return v_org;
end;
$$;

-- ---------------------------------------------------------------------------
-- Plans, prices and limits (edited by Brix4 staff in admin)
-- ---------------------------------------------------------------------------

create table public.plan_limits (
  plan text primary key check (plan in ('pilot', 'basic', 'pro', 'enterprise')),
  public_listings int check (public_listings is null or public_listings >= 0),   -- null = unlimited
  featured_credits int not null default 0 check (featured_credits >= 0)          -- free featured weeks per month paid
);
insert into public.plan_limits (plan, public_listings, featured_credits) values
  ('pilot', 10, 0), ('basic', 50, 2), ('pro', 200, 5), ('enterprise', null, 15)
on conflict (plan) do nothing;

create table public.billing_products (
  code text primary key check (code ~ '^[a-z0-9_]{2,40}$'),
  kind text not null check (kind in ('plan', 'featured')),
  plan text check (plan in ('basic', 'pro', 'enterprise')),
  label text not null check (length(label) between 1 and 80),
  price_paise int not null check (price_paise >= 100),
  duration_days int not null check (duration_days between 1 and 400),
  active boolean not null default true,
  sort int not null default 0,
  check ((kind = 'plan') = (plan is not null))
);
insert into public.billing_products (code, kind, plan, label, price_paise, duration_days, sort) values
  ('basic_month', 'plan', 'basic', 'Basic, 1 month', 49900, 30, 10),
  ('pro_month', 'plan', 'pro', 'Pro, 1 month', 79900, 30, 20),
  ('enterprise_month', 'plan', 'enterprise', 'Enterprise, 1 month', 99900, 30, 30),
  ('basic_year', 'plan', 'basic', 'Basic, 12 months', 499000, 365, 11),
  ('pro_year', 'plan', 'pro', 'Pro, 12 months', 799000, 365, 21),
  ('enterprise_year', 'plan', 'enterprise', 'Enterprise, 12 months', 999000, 365, 31),
  ('featured_week', 'featured', null, 'Featured listing, 7 days', 19900, 7, 50)
on conflict (code) do nothing;

alter table public.plan_limits enable row level security;
alter table public.billing_products enable row level security;
create policy "Anyone reads plan limits" on public.plan_limits for select to anon, authenticated using (true);
create policy "Anyone reads prices" on public.billing_products for select to anon, authenticated using (true);
grant select on public.plan_limits, public.billing_products to anon, authenticated;

create or replace function public.admin_update_product(p_code text, p_price_paise int, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();
  update public.billing_products set price_paise = p_price_paise, active = p_active where code = p_code;
end;
$$;

create or replace function public.admin_update_plan_limits(p_plan text, p_public_listings int, p_featured_credits int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assert_platform_admin();
  update public.plan_limits set public_listings = p_public_listings, featured_credits = p_featured_credits where plan = p_plan;
end;
$$;

-- Live listings allowed for an organization (owners: 3; agencies: by plan; null = unlimited).
create or replace function public.org_listing_limit(p_org uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select case when o.kind = 'owner' then 3 else l.public_listings end
  from public.organizations o left join public.plan_limits l on l.plan = o.plan
  where o.id = p_org;
$$;

-- Counted without RLS, so a telecaller's limited view of listings can't undercount.
create or replace function public.org_live_listings(p_org uuid, p_except uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.properties p
  where p.org_id = p_org and p.is_public and p.status = 'available' and p.id is distinct from p_except;
$$;
revoke all on function public.org_live_listings(uuid, uuid) from public, anon;
grant execute on function public.org_live_listings(uuid, uuid) to authenticated;

create or replace function public.enforce_listing_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_limit int;
  v_live int;
begin
  if not (new.is_public and new.status = 'available') then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.is_public and old.status = 'available' and old.org_id = new.org_id then
    return new;
  end if;
  -- Staff and database jobs aren't limited.
  if current_user not in ('anon', 'authenticated') or public.is_platform_admin() then
    return new;
  end if;
  v_limit := public.org_listing_limit(new.org_id);
  if v_limit is null then
    return new;
  end if;
  select public.org_live_listings(new.org_id, new.id) into v_live;
  if v_live >= v_limit then
    raise exception 'PLAN_LIMIT: Your plan allows % live listings on Brix4. Upgrade, or take another listing off the site first.', v_limit
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists properties_listing_limit on public.properties;
create trigger properties_listing_limit
before insert or update of is_public, status, org_id on public.properties
for each row execute function public.enforce_listing_limit();

-- Featured (paid or from plan credits), like verified_at: only staff and payment code can set it.
alter table public.properties add column if not exists featured_until timestamptz;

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
    new.featured_until := null;
  else
    new.verified_at := old.verified_at;
    new.reviewed_at := old.reviewed_at;
    new.featured_until := old.featured_until;
  end if;
  return new;
end;
$$;

-- Spend one plan credit: the listing is featured for 7 more days.
create or replace function public.use_featured_credit(p_property uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_until timestamptz;
begin
  select p.org_id into v_org from public.properties p where p.id = p_property and p.is_public and p.status = 'available';
  if v_org is null or not public.has_org_role(v_org, array['owner', 'manager']) then
    raise exception 'Only owners and managers can feature a live listing' using errcode = '42501';
  end if;
  update public.organizations set featured_credits = featured_credits - 1 where id = v_org and featured_credits > 0;
  if not found then
    raise exception 'No featured credits left';
  end if;
  update public.properties set featured_until = greatest(coalesce(featured_until, now()), now()) + interval '7 days'
  where id = p_property returning featured_until into v_until;
  return v_until;
end;
$$;

-- What the billing page shows.
create or replace function public.org_billing(p_org uuid)
returns table (plan text, subscription_status text, plan_ends_at timestamptz, featured_credits int, live_listings bigint, listing_limit int)
language sql
stable
security definer
set search_path = ''
as $$
  select o.plan, o.subscription_status, o.plan_ends_at, o.featured_credits,
    (select count(*) from public.properties p where p.org_id = o.id and p.is_public and p.status = 'available'),
    public.org_listing_limit(o.id)
  from public.organizations o
  where o.id = p_org and public.is_org_member(o.id);
$$;

-- ---------------------------------------------------------------------------
-- Payments (Razorpay)
-- ---------------------------------------------------------------------------

create table public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  product_code text not null references public.billing_products(code),
  property_id uuid references public.properties(id) on delete set null,
  amount_paise int not null,
  razorpay_order_id text not null unique,
  razorpay_payment_id text,
  status text not null default 'created' check (status in ('created', 'paid')),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index payment_orders_org_idx on public.payment_orders (org_id, created_at desc);
alter table public.payment_orders enable row level security;
create policy "Owners and managers read their payments" on public.payment_orders
for select to authenticated using (public.has_org_role(org_id, array['owner', 'manager']));
grant select on public.payment_orders to authenticated;

-- The server creates the Razorpay order, then records it here with an HMAC made with the same key secret,
-- so nobody can record an order (or a cheaper price) the server didn't create.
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
  insert into public.payment_orders (org_id, product_code, property_id, amount_paise, razorpay_order_id)
  values (p_org, p_product, case when v_product.kind = 'featured' then p_property end, p_amount_paise, p_razorpay_order_id);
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
  else
    update public.properties set featured_until = greatest(coalesce(featured_until, now()), now()) + make_interval(days => v_product.duration_days)
    where id = o.property_id;
  end if;
  return true;
end;
$$;
revoke all on function public.apply_payment(text, text, int) from public, anon, authenticated;

-- After checkout: Razorpay's signature is HMAC(order_id|payment_id) with the key secret.
create or replace function public.confirm_payment(p_razorpay_order_id text, p_payment_id text, p_signature text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text := public.app_secret('razorpay_key_secret');
begin
  if v_secret is null or public.hmac_sha256_hex(p_razorpay_order_id || '|' || p_payment_id, v_secret) <> lower(coalesce(p_signature, '')) then
    raise exception 'Payment could not be verified' using errcode = '42501';
  end if;
  return public.apply_payment(p_razorpay_order_id, p_payment_id);
end;
$$;

-- Razorpay webhook (payment.captured / order.paid), in case the buyer closed the page before confirm_payment ran.
create or replace function public.razorpay_webhook(p_body text, p_signature text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text := public.app_secret('razorpay_webhook_secret');
  v_event jsonb;
  v_payment jsonb;
begin
  if v_secret is null or public.hmac_sha256_hex(p_body, v_secret) <> lower(coalesce(p_signature, '')) then
    raise exception 'Bad signature' using errcode = '42501';
  end if;
  v_event := p_body::jsonb;
  if v_event ->> 'event' not in ('payment.captured', 'order.paid') then
    return false;
  end if;
  v_payment := v_event #> '{payload,payment,entity}';
  if v_payment is null or v_payment ->> 'status' <> 'captured' then
    return false;
  end if;
  return public.apply_payment(v_payment ->> 'order_id', v_payment ->> 'id', (v_payment ->> 'amount')::int);
end;
$$;

-- Daily: a paid plan that ran out more than 3 days ago goes back to the free plan (live listings stay up).
create or replace function public.expire_plans()
returns integer
language sql
security definer
set search_path = ''
as $$
  with x as (
    update public.organizations set plan = 'pilot', plan_ends_at = null
    where plan <> 'pilot' and plan_ends_at is not null and plan_ends_at < now() - interval '3 days'
    returning 1
  )
  select count(*)::int from x;
$$;
revoke all on function public.expire_plans() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- WhatsApp (Meta Cloud API). Nothing is queued or sent until Vault has whatsapp_token and whatsapp_phone_number_id.
-- Template "new_enquiry" (English) with 3 body variables: {{1}} name, {{2}} phone, {{3}} what they asked about.
-- ---------------------------------------------------------------------------

create table public.whatsapp_outbox (
  id uuid primary key default gen_random_uuid(),
  to_phone text not null,
  template text not null,
  params jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  request_id bigint,
  attempts int not null default 0
);
create index whatsapp_outbox_pending_idx on public.whatsapp_outbox (created_at) where sent_at is null;
alter table public.whatsapp_outbox enable row level security;

create or replace function public.send_queued_whatsapp()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := public.app_secret('whatsapp_token');
  v_sender text := public.app_secret('whatsapp_phone_number_id');
  m record;
  v_req bigint;
  v_sent int := 0;
begin
  if v_token is null or v_sender is null or to_regprocedure('net.http_post(text, jsonb, jsonb, jsonb, integer)') is null then
    return 0;
  end if;
  for m in select * from public.whatsapp_outbox where sent_at is null and attempts < 5 order by created_at limit 50 for update skip locked loop
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 10000)'
      into v_req
      using 'https://graph.facebook.com/v21.0/' || v_sender || '/messages',
        jsonb_build_object(
          'messaging_product', 'whatsapp', 'to', m.to_phone, 'type', 'template',
          'template', jsonb_build_object(
            'name', m.template, 'language', jsonb_build_object('code', 'en'),
            'components', jsonb_build_array(jsonb_build_object(
              'type', 'body',
              'parameters', (select coalesce(jsonb_agg(jsonb_build_object('type', 'text', 'text', left(v, 200))), '[]'::jsonb) from jsonb_array_elements_text(m.params) v)
            ))
          )
        ),
        jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_token);
    update public.whatsapp_outbox set sent_at = now(), request_id = v_req, attempts = attempts + 1 where id = m.id;
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end;
$$;
revoke all on function public.send_queued_whatsapp() from public, anon, authenticated;

-- New enquiry: email owners/managers (owners of private listings get a brix4.com link) and, when WhatsApp is set up,
-- a WhatsApp message to the agency's WhatsApp number.
create or replace function public.queue_enquiry_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead public.leads;
  v_org public.organizations;
  v_link text;
  v_digits text;
begin
  if new.kind <> 'note' or new.created_by is not null then
    return new;
  end if;
  select * into v_lead from public.leads where id = new.lead_id;
  select * into v_org from public.organizations where id = new.org_id;
  v_link := case when v_org.kind = 'owner' then 'https://brix4.com/my-listings' else 'https://agent.brix4.com/dashboard/leads/' || v_lead.id end;

  insert into public.email_outbox (to_email, subject, html, kind)
  select u.email,
    'New enquiry: ' || v_lead.full_name,
    public.email_layout(
      '<p style="font-size:16px;margin:0 0 8px"><b>' || public.html_escape(v_lead.full_name) || '</b> · ' || public.html_escape(v_lead.phone) || '</p>'
      || '<p style="margin:0 0 16px;color:#334155">' || public.html_escape(left(new.note, 600)) || '</p>'
      || '<a href="' || v_link || '" style="display:inline-block;background:#1d3a8a;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">'
      || case when v_org.kind = 'owner' then 'See your enquiries' else 'Open the lead' end || '</a>',
      case when v_org.kind = 'owner' then 'You get this because you listed a property on brix4.com.'
        else 'You get this because you are an owner or manager of this agency on Brix4. Turn these emails off in Settings.' end
    ),
    'new_enquiry'
  from public.organization_members m
  join auth.users u on u.id = m.user_id
  join public.profiles pr on pr.id = m.user_id
  where m.org_id = new.org_id and m.role in ('owner', 'manager') and u.email is not null and pr.email_new_enquiries;

  v_digits := regexp_replace(coalesce(v_org.whatsapp_number, ''), '\D', '', 'g');
  if length(v_digits) = 10 then
    v_digits := '91' || v_digits;
  end if;
  if length(v_digits) >= 11 and public.app_secret('whatsapp_token') is not null then
    insert into public.whatsapp_outbox (to_phone, template, params)
    values (v_digits, 'new_enquiry', jsonb_build_array(v_lead.full_name, v_lead.phone, left(new.note, 200)));
  end if;
  return new;
end;
$$;

-- Owner listings: buyers must sign in to contact a private owner (their number is shown only to signed-in users).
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
  v_kind text;
  v_title text;
begin
  select p.org_id, p.title, o.kind into v_org, v_title, v_kind
  from public.properties p join public.organizations o on o.id = p.org_id
  where p.id = p_property_id and p.is_public and p.status = 'available';
  if v_org is null or not public.org_is_live(v_org) then
    raise exception 'This listing is no longer available';
  end if;
  if v_kind = 'owner' and auth.uid() is null then
    raise exception 'Sign in to contact the owner' using errcode = '42501';
  end if;
  perform public.record_outside_lead(v_org, p_name, p_phone, null, p_message, p_property_id, 'website', 'Brix4 portal inquiry');
  if auth.uid() is not null then
    insert into public.buyer_enquiries (user_id, property_id, title, agency_name, agency_phone, agency_whatsapp, message)
    select auth.uid(), p_property_id, v_title, o.name, o.phone, coalesce(o.whatsapp_number, o.phone), nullif(left(btrim(coalesce(p_message, '')), 2000), '')
    from public.organizations o where o.id = v_org;
  end if;
end;
$$;

-- Schedules (Supabase only).
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname in ('brix4-send-whatsapp', 'brix4-expire-plans');
  perform cron.schedule('brix4-send-whatsapp', '*/5 * * * *', 'select public.send_queued_whatsapp()');
  perform cron.schedule('brix4-expire-plans', '15 0 * * *', 'select public.expire_plans()');
exception when others then
  raise notice 'Schedules not created: %', sqlerrm;
end;
$$;

-- ---------------------------------------------------------------------------
-- Portal: featured first, "Owner" listings, owner phone only for signed-in visitors
-- ---------------------------------------------------------------------------

drop function if exists public.portal_search(text, text, text, text, text, int, numeric, numeric, text, int, int, text, text, text[], boolean, boolean, boolean, uuid[], timestamptz, text, text);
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
    coalesce(array_length(p.media_urls, 1), 0), p.amenities, p.latitude, p.longitude, p.verified_at is not null, p.created_at,
    o.name, case when o.kind = 'owner' then null else o.slug end, case when o.kind = 'owner' and auth.uid() is null then null else o.phone end, case when o.kind = 'owner' and auth.uid() is null then null else coalesce(o.whatsapp_number, o.phone) end, o.verified_at is not null,
    case when o.kind = 'owner' then 'owner' else 'agent' end, coalesce(p.featured_until > now(), false),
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
    p.id, p.title, p.property_type, p.listing_kind, p.market, p.price, p.bedrooms, p.bathrooms, p.area_sqft,
    p.furnishing, p.possession, p.facing, p.floor_number, p.description, p.locality, p.city, p.state,
    p.project_name, p.rera_number, p.hero_image_url, p.media_urls, p.latitude, p.longitude,
    p.amenities, p.video_url, p.floor_plan_url, p.maintenance_monthly, p.deposit, p.available_from, p.parking, p.pets_allowed,
    p.verified_at is not null, p.created_at, p.updated_at,
    o.name, case when o.kind = 'owner' then null else o.slug end, case when o.kind = 'owner' and auth.uid() is null then null else o.phone end, case when o.kind = 'owner' and auth.uid() is null then null else coalesce(o.whatsapp_number, o.phone) end, o.rera_agent_number, o.verified_at is not null,
    r.rating, coalesce(r.reviews, 0),
    case when o.kind = 'owner' then 'owner' else 'agent' end, coalesce(p.featured_until > now(), false)
  from public.properties p
  join public.organizations o on o.id = p.org_id
  left join lateral public.org_rating(o.id) r on true
  where p.id = p_id
    and p.is_public
    and p.status = 'available'
    and coalesce(o.subscription_status, 'trial') not in ('suspended', 'cancelled');
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

do $$
declare f text;
begin
  foreach f in array array[
    'portal_search(text, text, text, text, text, int, numeric, numeric, text, int, int, text, text, text[], boolean, boolean, boolean, uuid[], timestamptz, text, text, text)',
    'portal_listing(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  foreach f in array array[
    'ensure_owner_account(text, text)', 'use_featured_credit(uuid)', 'org_billing(uuid)',
    'record_payment_order(text, uuid, text, uuid, int, text)', 'confirm_payment(text, text, text)',
    'admin_update_product(text, int, boolean)', 'admin_update_plan_limits(text, int, int)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- The webhook route calls this without a user session.
  revoke all on function public.razorpay_webhook(text, text) from public;
  grant execute on function public.razorpay_webhook(text, text) to anon, authenticated;
  revoke all on function public.org_listing_limit(uuid) from public, anon;
  grant execute on function public.org_listing_limit(uuid) to authenticated;
end;
$$;
