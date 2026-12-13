-- Launch switch: until a Brix4 admin presses "Launch Brix4" (Admin -> Launch), the public site shows
-- "Coming soon". Pressing it records the moment, once and for good; there is no button to undo it
-- (in an emergency: delete from public.site_launch; in the SQL editor).

create table public.site_launch (
  id boolean primary key default true check (id),
  launched_at timestamptz not null default now(),
  launched_by uuid references auth.users (id) on delete set null
);

alter table public.site_launch enable row level security;
-- No policies: read through site_launched_at(), written only by launch_site().

-- When the site went live, or null while it's still "Coming soon". Public: the website asks on every visit.
create or replace function public.site_launched_at()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select launched_at from public.site_launch where id;
$$;

revoke execute on function public.site_launched_at() from public;
grant execute on function public.site_launched_at() to anon, authenticated;

-- The launch button. Brix4 admins only; pressing it again keeps the first moment.
create or replace function public.launch_site()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only Brix4 admins can launch the site';
  end if;
  insert into public.site_launch (launched_by) values (auth.uid()) on conflict (id) do nothing;
  return (select launched_at from public.site_launch where id);
end;
$$;

revoke execute on function public.launch_site() from public, anon;
grant execute on function public.launch_site() to authenticated;
