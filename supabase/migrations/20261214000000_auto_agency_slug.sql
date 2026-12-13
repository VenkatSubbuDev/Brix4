-- Every agency gets its website name automatically.
--
-- New agencies were created without a slug, so the app's "My website" fell back to agent.brix4.com and the
-- agent had no <name>.brix4.com site until they claimed one in Settings. Now an agency gets a slug from its
-- name when it is created ("Ravi Properties" -> ravi-properties.brix4.com; "ravi-properties-2" if taken).
-- The agent can still change it in Settings. Private owners (kind 'owner') don't get one.

create or replace function public.suggest_agency_slug(p_name text, p_exclude uuid default null)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  base text;
  candidate text;
  n int := 1;
begin
  base := lower(coalesce(p_name, ''));
  base := regexp_replace(base, '[^a-z0-9]+', '-', 'g');
  base := regexp_replace(base, '(^-+|-+$)', '', 'g');
  base := left(base, 40);
  base := regexp_replace(base, '-+$', '', 'g');
  if base = '' then
    base := 'agency';
  elsif base in ('www', 'app', 'api', 'admin', 'dashboard', 'mail', 'static', 'assets', 'help', 'support', 'blog', 'brix4', 'agent', 'agents') then
    base := base || '-agency'; -- these names are Brix4's own hosts (agent.brix4.com is the CRM)
  end if;
  candidate := base;
  while exists (select 1 from public.organizations o where o.slug = candidate and o.id is distinct from p_exclude) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  return candidate;
end;
$$;

revoke all on function public.suggest_agency_slug(text, uuid) from public, anon, authenticated;

create or replace function public.organizations_default_slug()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.slug is null and new.kind = 'agency' then
    new.slug := public.suggest_agency_slug(new.name, new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists organizations_default_slug on public.organizations;
create trigger organizations_default_slug
  before insert on public.organizations
  for each row execute function public.organizations_default_slug();

-- Existing agencies without a website name get one now.
do $$
declare
  r record;
begin
  for r in select id, name from public.organizations where slug is null and kind = 'agency' order by created_at loop
    update public.organizations set slug = public.suggest_agency_slug(r.name, r.id) where id = r.id;
  end loop;
end;
$$;
