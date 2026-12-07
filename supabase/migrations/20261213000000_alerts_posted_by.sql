-- Saved-search alerts respect the "Posted by" filter (owners only / agents only) added in Phase 3.
-- Saved searches store their filters as JSON; postedBy is "owner", "agent" or null.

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
        p_pets => nullif((f ->> 'pets')::boolean, false), p_since => s.last_alerted_at, p_locality => f ->> 'locality',
        p_posted_by => f ->> 'postedBy'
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
