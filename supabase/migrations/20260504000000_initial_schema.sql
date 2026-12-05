create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  company_name text,
  role text not null default 'partner',
  phone text,
  city text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Profiles manage own record"
on public.profiles
for all
using (auth.uid() = id)
with check (auth.uid() = id);

create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  property_type text not null,
  listing_kind text not null default 'sale',
  city text not null,
  locality text,
  price numeric(14, 2) not null,
  status text not null default 'draft',
  bedrooms integer,
  bathrooms integer,
  area_sqft integer,
  description text,
  hero_image_url text,
  media_urls text[] not null default '{}',
  is_ad_ready boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.properties enable row level security;

create policy "Partners manage own properties"
on public.properties
for all
using (auth.uid() = partner_id)
with check (auth.uid() = partner_id);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid references public.properties(id) on delete set null,
  full_name text not null,
  phone text,
  email text,
  source text,
  status text not null default 'new',
  notes text,
  budget numeric(14, 2),
  created_at timestamptz not null default now()
);

alter table public.leads enable row level security;

create policy "Partners manage own leads"
on public.leads
for all
using (auth.uid() = partner_id)
with check (auth.uid() = partner_id);

create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid references public.properties(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete cascade,
  scheduled_for timestamptz not null,
  status text not null default 'scheduled',
  notes text,
  created_at timestamptz not null default now()
);

alter table public.visits enable row level security;

create policy "Partners manage own visits"
on public.visits
for all
using (auth.uid() = partner_id)
with check (auth.uid() = partner_id);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid references public.properties(id) on delete set null,
  title text not null,
  channel text not null,
  budget numeric(14, 2),
  status text not null default 'draft',
  impressions integer not null default 0,
  leads_generated integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.campaigns enable row level security;

create policy "Partners manage own campaigns"
on public.campaigns
for all
using (auth.uid() = partner_id)
with check (auth.uid() = partner_id);

insert into storage.buckets (id, name, public)
values ('property-media', 'property-media', true)
on conflict (id) do nothing;
