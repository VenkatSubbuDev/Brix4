-- Phone notifications for the Android app. Every in-app notification (new enquiry, visit, message, lead given to you,
-- rental ending) also goes to the phones where the person turned notifications on, and saved searches now create
-- an in-app notification too, next to the daily email.
--
-- Off until two secrets are in Vault (docs/phone-notifications.md): push_url and push_secret. Needs 20261227000000 (PG and shared rooms).

-- One row per phone. The token is the phone's address at Firebase. Only the functions below touch this table.
create table public.push_tokens (
  token text primary key check (length(token) between 20 and 4096),
  user_id uuid not null references auth.users(id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;

-- Turn on for this phone. A phone belongs to the last person who signed in on it.
create function public.save_push_token(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  insert into public.push_tokens (token, user_id) values (p_token, auth.uid())
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
  -- The ten phones used most recently.
  delete from public.push_tokens where user_id = auth.uid()
    and token not in (select t.token from public.push_tokens t where t.user_id = auth.uid() order by t.updated_at desc, (t.token = p_token) desc limit 10);
end;
$$;

-- Turn off, or sign out, on this phone.
create function public.remove_push_token(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;

-- The website server reports phones that no longer have the app.
create function public.forget_push_tokens(p_secret text, p_tokens text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_secret is null or p_secret is distinct from public.app_secret('push_secret') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  delete from public.push_tokens where token = any (p_tokens);
end;
$$;

revoke all on function public.save_push_token(text) from public, anon;
revoke all on function public.remove_push_token(text) from public, anon;
revoke all on function public.forget_push_tokens(text, text[]) from public;
grant execute on function public.save_push_token(text) to authenticated;
grant execute on function public.remove_push_token(text) to authenticated;
grant execute on function public.forget_push_tokens(text, text[]) to anon, authenticated;

-- Hands new notifications to the website server, which sends them through Firebase. pg_net posts after the transaction
-- commits, so nobody waits for it, and any problem here never stops the enquiry or message being saved.
create function public.send_phone_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_messages jsonb;
  v_url text;
  v_secret text;
begin
  select jsonb_agg(jsonb_build_object(
    'token', t.token,
    'title', f.title,
    -- A lead's phone number stays out of the notification.
    'body', case when f.kind = 'lead_assigned' then null else f.body end,
    'link', f.link
  )) into v_messages
  from fresh f join public.push_tokens t on t.user_id = f.user_id;
  if v_messages is null then
    return null;
  end if;
  v_url := public.app_secret('push_url');
  v_secret := public.app_secret('push_secret');
  if v_url is null or v_secret is null or to_regprocedure('net.http_post(text, jsonb, jsonb, jsonb, integer)') is null then
    return null;
  end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 10000)'
    using v_url, jsonb_build_object('messages', v_messages),
      jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret);
  return null;
exception when others then
  raise warning 'Phone notification not sent: %', sqlerrm;
  return null;
end;
$$;
revoke all on function public.send_phone_notifications() from public, anon, authenticated;

create trigger notifications_to_phones
after insert on public.notifications
referencing new table as fresh
for each statement execute function public.send_phone_notifications();

-- ---------------------------------------------------------------------------
-- New homes for a saved search: a notification next to the email. The function is edited in place, so other changes to
-- it (the email wording, for one) are kept, and this file stops with an error if the line it needs isn't there.
-- ---------------------------------------------------------------------------

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('enquiry', 'visit_booked', 'lead_assigned', 'message', 'rental_renewal', 'new_homes'));

do $patch$
declare
  v_def text := pg_get_functiondef('public.queue_search_alerts()'::regprocedure);
  v_find text := 'v_queued := v_queued + 1;';
begin
  if position(v_find in v_def) = 0 then
    raise exception 'queue_search_alerts does not contain: %', v_find;
  end if;
  execute replace(v_def, v_find, v_find || $add$
      insert into public.notifications (user_id, kind, title, link)
      values (s.user_id, 'new_homes', left(v_count || ' new home' || case when v_count = 1 then '' else 's' end || ': ' || s.label, 200), v_root || '/explore' || s.query);$add$);
end
$patch$;
