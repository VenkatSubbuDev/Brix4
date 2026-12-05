-- Agent sites, website inquiries and message templates.
--
--   * Every agency (organization) can claim a slug. Its public site is <slug>.brix4.com: the agent's name,
--     phone/WhatsApp, RERA number and their public listings, with an inquiry form.
--   * Website inquiries become leads (source 'website') through submit_inquiry(), which anon may call.
--     A repeat inquiry from the same phone adds a note to the existing lead instead of a duplicate.
--   * message_templates: the agency's saved WhatsApp/SMS texts ("Hi {name}, sharing the flat in …").

-- Slugs that would clash with our own hosts.
alter table public.organizations
  add constraint organizations_slug_reserved_check check (
    slug is null or slug not in ('www', 'app', 'api', 'admin', 'dashboard', 'mail', 'static', 'assets', 'help', 'support', 'blog', 'brix4')
  );

-- Public profile of an agent site. Only columns that are meant to be public.
create or replace function public.get_agent_site(p_slug text)
returns table (
  org_id uuid,
  name text,
  slug text,
  city text,
  phone text,
  whatsapp_number text,
  rera_agent_number text,
  logo_url text
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.name, o.slug, o.city, o.phone, o.whatsapp_number, o.rera_agent_number, o.logo_url
  from public.organizations o
  where o.slug = lower(btrim(p_slug));
$$;

grant execute on function public.get_agent_site(text) to anon, authenticated;

-- An inquiry from an agent's public site. Creates a lead, or notes a repeat inquiry on the existing one.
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
  v_lead uuid;
  v_property uuid;
  v_title text;
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_message text := nullif(btrim(coalesce(p_message, '')), '');
begin
  select o.id into v_org from public.organizations o where o.slug = lower(btrim(p_slug));
  if v_org is null then
    raise exception 'This agent site does not exist';
  end if;
  if length(v_name) < 1 or length(v_name) > 120 then
    raise exception 'Enter your name';
  end if;
  if length(v_phone) > 20 or length(regexp_replace(v_phone, '\D', '', 'g')) < 10 then
    raise exception 'Enter a valid phone number';
  end if;
  if v_message is not null and length(v_message) > 1000 then
    raise exception 'Message is too long';
  end if;

  select p.id, p.title into v_property, v_title
  from public.properties p
  where p.id = p_property_id and p.org_id = v_org and p.is_public;

  insert into public.leads (org_id, full_name, phone, source, status, property_id, notes, created_by)
  values (v_org, v_name, v_phone, 'website', 'new', v_property, v_message, null)
  on conflict (org_id, phone_normalized) do nothing
  returning id into v_lead;

  if v_lead is null then
    -- Already a lead: bring it back to the top of today's list if it is still open.
    select l.id into v_lead
    from public.leads l
    where l.org_id = v_org and l.phone_normalized = public.normalize_in_phone(v_phone);

    update public.leads
    set next_follow_up_at = now()
    where id = v_lead and status not in ('won', 'lost');
  end if;

  insert into public.lead_interactions (org_id, lead_id, kind, note, created_by)
  values (
    v_org,
    v_lead,
    'note',
    'Website inquiry' || coalesce(' about ' || v_title, '') || coalesce(': ' || v_message, ''),
    null
  );
end;
$$;

grant execute on function public.submit_inquiry(text, text, text, text, uuid) to anon, authenticated;

-- Saved message texts. Placeholders: {name} {agent} {agency} {property}.
create table public.message_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  body text not null check (length(btrim(body)) between 1 and 1000),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index message_templates_org_idx on public.message_templates (org_id);

alter table public.message_templates enable row level security;

create policy "Members read templates" on public.message_templates
for select to authenticated using (public.is_org_member(org_id));

create policy "Members add templates" on public.message_templates
for insert to authenticated with check (public.is_org_member(org_id));

create policy "Owners and managers edit templates" on public.message_templates
for update to authenticated
using (public.has_org_role(org_id, array['owner', 'manager']))
with check (public.has_org_role(org_id, array['owner', 'manager']));

create policy "Owners and managers delete templates" on public.message_templates
for delete to authenticated using (public.has_org_role(org_id, array['owner', 'manager']));
