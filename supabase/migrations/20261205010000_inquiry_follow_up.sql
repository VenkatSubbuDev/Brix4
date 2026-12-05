-- New website inquiries are due for a call right away, so they show under "Calls due today".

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

  insert into public.leads (org_id, full_name, phone, source, status, property_id, notes, created_by, next_follow_up_at)
  values (v_org, v_name, v_phone, 'website', 'new', v_property, v_message, null, now())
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
