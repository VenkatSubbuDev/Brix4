-- Listings stay true: every 15 days we ask "is it still available?", and a listing whose owner doesn't answer twice comes
-- off the site. Also: a listing can say when it becomes free (search, cards), and properties get a district.

alter table public.properties
  add column if not exists district text check (length(district) <= 80),
  -- Existing listings start from today, so nobody is asked on the first day.
  add column if not exists confirmed_at timestamptz not null default now(),  -- last time its people said, or showed, it is right
  add column if not exists freshness_asks smallint not null default 0,       -- questions since then
  add column if not exists freshness_asked_at timestamptz,
  add column if not exists stale_hidden_at timestamptz;                       -- we took it off the site; null once shown again

create index if not exists properties_freshness_idx on public.properties (confirmed_at) where is_public and status = 'available';

-- Anything the listing's own people change counts as an answer. They can't set these columns to something else, and
-- Brix4 staff fixing a listing isn't an answer. Runs after properties_set_updated_at (triggers fire in name order).
create or replace function public.track_freshness()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    -- A question isn't an edit: leave "updated" as it was.
    if tg_op = 'UPDATE' and new.freshness_asks is distinct from old.freshness_asks then
      new.updated_at := old.updated_at;
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and not public.is_org_member(old.org_id) then
    new.confirmed_at := old.confirmed_at;
    new.freshness_asks := old.freshness_asks;
    new.freshness_asked_at := old.freshness_asked_at;
    new.stale_hidden_at := old.stale_hidden_at;
    return new;
  end if;
  new.confirmed_at := now();
  new.freshness_asks := 0;
  new.freshness_asked_at := null;
  new.stale_hidden_at := case when tg_op = 'UPDATE' and new.status = 'available' and not new.is_public then old.stale_hidden_at end;
  return new;
end;
$$;
drop trigger if exists properties_track_freshness on public.properties;
create trigger properties_track_freshness before insert or update on public.properties
for each row execute function public.track_freshness();

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('enquiry', 'visit_booked', 'lead_assigned', 'message', 'rental_renewal', 'new_homes', 'listing_check'));
alter table public.email_outbox drop constraint if exists email_outbox_kind_check;
alter table public.email_outbox add constraint email_outbox_kind_check
  check (kind in ('new_enquiry', 'search_alert', 'rental_renewal', 'chat_reply', 'listing_check'));

-- Daily. One notification and one email per account, whatever the number of listings:
--   * on the site, last confirmed 15 days ago: asked, and asked again 5 days later
--   * no answer 5 days after the second question: taken off the site, and told so
--   * rented, and free again within 60 days: asked once whether to show it again (never shown by itself)
create or replace function public.queue_listing_checks()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  o record;
  v_ask uuid[];
  v_hide uuid[];
  v_free uuid[];
  v_base text;
  v_title text;
  v_html text;
  v_count int := 0;
begin
  for o in
    select g.id, g.kind
    from public.organizations g
    join public.properties p on p.org_id = g.id
    where public.org_is_live(g.id)
      and (
        (p.is_public and p.status = 'available' and (
          (p.freshness_asks = 0 and p.confirmed_at < now() - interval '15 days')
          or (p.freshness_asks > 0 and p.freshness_asked_at < now() - interval '5 days')))
        or (p.status = 'rented' and p.freshness_asks = 0 and p.available_from <= current_date + 60)
      )
    group by g.id, g.kind
    order by min(p.confirmed_at)
    -- shortcut: 40 accounts a day, because the free email plan sends 100 a day; the rest are asked the next day.
    -- Raise it with the email plan.
    limit 40
  loop
    select
      array_agg(p.id) filter (where p.status = 'available' and p.freshness_asks < 2),
      array_agg(p.id) filter (where p.status = 'available' and p.freshness_asks >= 2),
      array_agg(p.id) filter (where p.status = 'rented')
    into v_ask, v_hide, v_free
    from public.properties p
    where p.org_id = o.id and (
      (p.is_public and p.status = 'available' and (
        (p.freshness_asks = 0 and p.confirmed_at < now() - interval '15 days')
        or (p.freshness_asks > 0 and p.freshness_asked_at < now() - interval '5 days')))
      or (p.status = 'rented' and p.freshness_asks = 0 and p.available_from <= current_date + 60)
    );

    update public.properties set freshness_asks = freshness_asks + 1, freshness_asked_at = now()
    where id = any (coalesce(v_ask, '{}') || coalesce(v_free, '{}'));
    update public.properties set is_public = false, stale_hidden_at = now() where id = any (v_hide);

    v_base := case when o.kind = 'owner' then 'https://brix4.com/my-listings' else 'https://agent.brix4.com/dashboard/properties' end;
    v_title := case
      when v_ask is not null then case when cardinality(v_ask) = 1 then 'Is your listing still available?' else 'Are your ' || cardinality(v_ask) || ' listings still available?' end
      when v_free is not null then 'Your rented property is free again soon'
      else 'We took ' || case when cardinality(v_hide) = 1 then 'a listing' else cardinality(v_hide) || ' listings' end || ' off Brix4' end;

    select string_agg(
      '<p style="margin:0 0 6px"><b>' || s.head || '</b></p><p style="margin:0 0 10px;color:#475569">' || s.body || '</p><ul style="padding-left:18px;margin:0 0 16px">'
      || (select string_agg('<li style="margin:0 0 6px"><a href="' || v_base || '/' || p.id || '" style="color:#1d3a8a;font-weight:600">' || public.html_escape(p.title) || '</a>'
            || case when s.n = 2 then ' · free from ' || to_char(p.available_from, 'FMDD Mon YYYY') else '' end || '</li>', '' order by p.title)
          from public.properties p where p.id = any (s.ids))
      || '</ul>', '' order by s.n)
    into v_html
    from (values
      (1, v_ask, 'Still available?', 'Tap Still available to keep it on Brix4, or mark it sold or rented. A listing with no answer to two questions is hidden.'),
      (2, v_free, 'Free again soon', 'The date you gave is near. Show it again now, and buyers will see the date it is free from.'),
      (3, v_hide, 'Hidden from Brix4', 'We asked twice and got no answer, so buyers no longer see it. Nothing is deleted: tap Show again if it is still available.')
    ) as s (n, ids, head, body)
    where s.ids is not null;

    perform public.notify_org(o.id, null, 'listing_check', v_title,
      (select string_agg(x.title, ', ') from (
        select p.title from public.properties p where p.id = any (coalesce(v_ask, v_free, v_hide)) order by p.title limit 3) x),
      v_base);
    insert into public.email_outbox (to_email, subject, html, kind)
    select distinct u.email, v_title,
      public.email_layout(v_html || '<a href="' || v_base || '" style="display:inline-block;background:#1d3a8a;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:600">Open my listings</a>',
        'You get this because you have listings on Brix4. We ask so buyers don''t call you about homes that are gone.'),
      'listing_check'
    from public.organization_members m join auth.users u on u.id = m.user_id
    where m.org_id = o.id and m.role in ('owner', 'manager') and u.email is not null;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.queue_listing_checks() from public, anon, authenticated;

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'brix4-listing-checks';
  perform cron.schedule('brix4-listing-checks', '30 4 * * *', 'select public.queue_listing_checks()');
exception when others then
  raise notice 'Schedule not created: %', sqlerrm;
end;
$$;

-- ---------------------------------------------------------------------------
-- "Free from" in search (a move-in filter, and the date on cards), and on the property page before signing in.
-- The functions are edited in place, so other changes to them are kept, and this file stops with an error if a line it
-- needs isn't there.
-- ---------------------------------------------------------------------------

do $patch$
declare
  c record;
  v_def text;
begin
  -- Search: a new parameter and a new column, so the old function has to go.
  v_def := pg_get_functiondef('public.portal_search'::regproc);
  for c in
    select * from (values
      ('p_meals boolean DEFAULT NULL::boolean)', 'p_meals boolean DEFAULT NULL::boolean, p_available_by date DEFAULT NULL::date)'),
      ('meals_included boolean)', 'meals_included boolean, available_from date)'),
      ('p.room_sharing, p.meals_included', 'p.room_sharing, p.meals_included, p.available_from'),
      ('and (p_meals is not true or p.meals_included)',
       'and (p_meals is not true or p.meals_included)
    and (p_available_by is null or p.available_from is null or p.available_from <= p_available_by)')
    ) as t (find, put)
  loop
    if position(c.find in v_def) = 0 then
      raise exception 'portal_search does not contain: %', c.find;
    end if;
    v_def := replace(v_def, c.find, c.put);
  end loop;
  execute 'drop function ' || 'public.portal_search'::regproc::oid::regprocedure;
  execute v_def;

  for c in
    select * from (values
      ('public.portal_listing(uuid)', 'case when v.signed_in then p.available_from end', 'p.available_from'),
      ('public.queue_search_alerts()', $q$p_posted_by => f ->> 'postedBy'$q$,
        $q$p_posted_by => f ->> 'postedBy', p_available_by => case f ->> 'moveIn' when 'now' then current_date when '1m' then current_date + 30 when '3m' then current_date + 90 end$q$)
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

revoke all on function public.portal_search from public;
grant execute on function public.portal_search to anon, authenticated;
