-- Leads module support (plan step 3)
--
-- 1. Phone dedupe becomes a plain unique constraint instead of a partial index, so CSV import can use
--    INSERT ... ON CONFLICT (org_id, phone_normalized) DO NOTHING through PostgREST (it can't target a
--    partial index). NULL phones still never conflict, because NULLs are distinct in unique constraints.
-- 2. Every status change is written to the lead's timeline automatically.

drop index if exists public.leads_org_phone_key;
alter table public.leads add constraint leads_org_phone_key unique (org_id, phone_normalized);

create or replace function public.log_lead_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.lead_interactions (org_id, lead_id, kind, note, created_by)
  values (
    new.org_id,
    new.id,
    'status_change',
    old.status || ' → ' || new.status
      || case when new.status = 'lost' and new.lost_reason is not null then ': ' || new.lost_reason else '' end,
    auth.uid()
  );
  return new;
end;
$$;

create trigger leads_log_status_change
after update of status on public.leads
for each row
when (old.status is distinct from new.status)
execute function public.log_lead_status_change();
