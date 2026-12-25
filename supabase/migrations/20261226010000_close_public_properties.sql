-- Signed-out callers could read every column of every public listing straight from the table, which would go around
-- the sign-in step. Apply AFTER the website code that uses agent_site_listings() is live, or agents' own sites
-- show no listings in between.
drop policy if exists "Anyone reads public listings" on public.properties;
create policy "Signed-in people read public listings" on public.properties
for select to authenticated using (is_public and status = 'available');
