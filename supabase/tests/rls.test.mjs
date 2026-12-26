// Applies the Supabase migrations to PGlite (Postgres in WASM) with small stubs for
// Supabase's auth and storage schemas, seeds v1 data, then checks RLS as different users.
// Run: npm run test:db
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
import { createHmac } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const db = new PGlite({ extensions: { pgcrypto } });

let passed = 0;
let failed = 0;
const ok = (cond, label, extra = "") => {
  if (cond) { passed++; console.log("  PASS", label); }
  else { failed++; console.log("  FAIL", label, extra); }
};

// --- Supabase stubs -------------------------------------------------------
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean default false);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text);
  alter table storage.objects enable row level security;
  grant usage on schema public, auth, storage to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  grant all on storage.objects to anon, authenticated;
  grant select on storage.buckets to anon, authenticated;
`);

// --- v1 migration, then some v1 data, then v2 -----------------------------
console.log("Applying", files[0]);
await db.exec(readFileSync(join(dir, files[0]), "utf8"));

const legacyUser = "00000000-0000-4000-8000-0000000000aa";
await db.exec(`
  insert into auth.users (id, email, raw_user_meta_data) values
    ('${legacyUser}', 'old@example.com', '{"full_name":"Old Broker","company_name":"Old Realty"}');
  insert into public.profiles (id, full_name) values ('${legacyUser}', 'Old Broker');
  insert into public.properties (id, partner_id, title, property_type, city, price)
    values ('00000000-0000-4000-8000-0000000000b1', '${legacyUser}', 'Old flat', 'Apartment', 'Bengaluru', 9000000);
  insert into public.leads (partner_id, property_id, full_name, phone, source, status)
    values ('${legacyUser}', '00000000-0000-4000-8000-0000000000b1', 'Old Lead', '98450 11111', 'Meta Ads', 'Site visit');
  insert into public.visits (partner_id, scheduled_for) values ('${legacyUser}', now());
`);

for (const f of files.slice(1)) {
  console.log("Applying", f);
  await db.exec(readFileSync(join(dir, f), "utf8"));
}

// --- helpers --------------------------------------------------------------
async function as(uid, sql, params = []) {
  return db.transaction(async (tx) => {
    if (uid === "anon") {
      await tx.query("set local role anon");
    } else {
      await tx.query("set local role authenticated");
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
    }
    return tx.query(sql, params);
  });
}
async function fails(uid, sql, params = []) {
  try { await as(uid, sql, params); return null; } catch (e) { return e.message; }
}
const one = async (sql, params) => (await db.query(sql, params)).rows[0];

console.log("\nv1 data migrated");
const legacyOrg = await one("select org_id from organization_members where user_id = $1 and role = 'owner'", [legacyUser]);
ok(!!legacyOrg, "legacy user got an owner org");
const oldLead = await one("select org_id, status, phone_normalized, created_by from leads where full_name = 'Old Lead'");
ok(oldLead.org_id === legacyOrg.org_id, "legacy lead moved into that org");
ok(oldLead.status === "visit_scheduled", "v1 status 'Site visit' mapped to visit_scheduled", oldLead.status);
ok(oldLead.phone_normalized === "+919845011111", "legacy phone normalised", oldLead.phone_normalized);
ok(oldLead.created_by === legacyUser, "partner_id became created_by");
ok((await one("select org_name from (select name as org_name from organizations where id = $1) x", [legacyOrg.org_id])).org_name === "Old Realty", "org named from company_name");

console.log("\nPhone normalisation");
for (const [raw, want] of [
  ["98450 12345", "+919845012345"], ["+91-98450-12345", "+919845012345"], ["098450 12345", "+919845012345"],
  ["0091 98450 12345", "+919845012345"], ["919845012345", "+919845012345"], ["080 4123 4567", "+918041234567"],
  ["+1 415 555 0100", "+14155550100"], ["", null], [null, null]
]) {
  const got = (await one("select public.normalize_in_phone($1) as p", [raw])).p;
  ok(got === want, `${JSON.stringify(raw)} -> ${want}`, `got ${got}`);
}

console.log("\nSignup trigger");
const A = "00000000-0000-4000-8000-00000000000a"; // agency owner
const B = "00000000-0000-4000-8000-00000000000b"; // telecaller in A's org (also owns own org)
const C = "00000000-0000-4000-8000-00000000000c"; // outsider
await db.exec(`
  insert into auth.users (id, email, raw_user_meta_data) values
    ('${A}', 'a@example.com', '{"full_name":"Ramesh Gowda","company_name":"Gowda Realty"}'),
    ('${B}', 'b@example.com', '{"name":"Shwetha"}'),
    ('${C}', 'c@example.com', null);
`);
ok(!(await one("select org_id from organization_members where user_id = $1", [C])), "sign-up without an agency name creates no agency (buyers)");
await as(B, "select ensure_my_agency()");
await as(C, "select ensure_my_agency()");
ok((await as(C, "select ensure_my_agency() as o")).rows[0].o === (await one("select org_id from organization_members where user_id = $1", [C])).org_id, "ensure_my_agency is idempotent");
ok((await one("select count(*)::int as n from organization_members where user_id = $1", [C])).n === 1, "only one agency per first visit");
const orgA = (await one("select org_id from organization_members where user_id = $1", [A])).org_id;
const orgC = (await one("select org_id from organization_members where user_id = $1", [C])).org_id;
ok(!!orgA && !!orgC, "each new user gets a profile, org and owner membership");
ok((await one("select full_name from profiles where id = $1", [B])).full_name === "Shwetha", "Google-style 'name' used for profile");
ok((await one("select name from organizations where id = $1", [orgC])).name === "c", "org name falls back to email");

console.log("\nTeam membership");
ok(!(await fails(A, "insert into organization_members (org_id, user_id, role) values ($1, $2, 'telecaller')", [orgA, B])), "owner adds telecaller");
ok(!!(await fails(B, "insert into organization_members (org_id, user_id, role) values ($1, $2, 'manager')", [orgA, C])), "telecaller cannot add members");
const promote = await as(B, "update organization_members set role = 'owner' where org_id = $1 and user_id = $2", [orgA, B]);
ok(promote.affectedRows === 0, "telecaller cannot promote self");
ok((await as(B, "select user_id from organization_members where org_id = $1", [orgA])).rows.length === 2, "telecaller sees teammates");
ok((await as(C, "select 1 from organizations where id = $1", [orgA])).rows.length === 0, "outsider cannot see org");
ok((await as(B, "select full_name from profiles where id = $1", [A])).rows.length === 1, "teammate profile visible");
ok((await as(C, "select full_name from profiles where id = $1", [A])).rows.length === 0, "outsider profile hidden");
ok(/at least one owner/.test(await fails(A, "delete from organization_members where org_id = $1 and user_id = $2", [orgA, A]) ?? ""), "last owner cannot leave");
ok(/permission denied/.test(await fails(A, "update organizations set plan = 'enterprise' where id = $1", [orgA]) ?? ""), "owner cannot change plan");
ok((await as(A, "update organizations set city = 'Bengaluru' where id = $1", [orgA])).affectedRows === 1, "owner can edit agency details");

console.log("\nLeads RLS");
const L1 = "00000000-0000-4000-8000-0000000000e1";
const L2 = "00000000-0000-4000-8000-0000000000e2";
await as(A, `insert into leads (id, org_id, full_name, phone, source, assigned_to, created_by) values
  ($1, $3, 'Suresh Reddy', '99000 00101', '99acres', $4, $5),
  ($2, $3, 'Kavya Nair', '99000 00102', 'whatsapp', null, $5)`, [L1, L2, orgA, B, A]);
ok((await as(A, "select id from leads where org_id = $1", [orgA])).rows.length === 2, "owner sees all org leads");
const bLeads = (await as(B, "select id from leads where org_id = $1", [orgA])).rows.map((r) => r.id);
ok(bLeads.length === 1 && bLeads[0] === L1, "telecaller sees only assigned lead", JSON.stringify(bLeads));
ok((await as(C, "select id from leads")).rows.length === 0, "outsider sees no leads");
ok(!!(await fails(C, "insert into leads (org_id, full_name, created_by) values ($1, 'x', $2)", [orgA, C])), "outsider cannot add lead to another org");
ok(!!(await fails(B, "insert into leads (org_id, full_name, created_by) values ($1, 'x', $2)", [orgA, A])), "cannot spoof created_by");
ok((await as(B, "delete from leads where id = $1", [L1])).affectedRows === 0, "telecaller cannot delete lead");
ok(/leads_org_phone_key/.test(await fails(A, "insert into leads (org_id, full_name, phone, created_by) values ($1, 'Dup', '+91-99000-00101', $2)", [orgA, A]) ?? ""), "duplicate phone in same org rejected");
ok(!(await fails(C, "insert into leads (org_id, full_name, phone, created_by) values ($1, 'Same phone other org', '9900000101', $2)", [orgC, C])), "same phone allowed in another org");
ok(/leads_lost_reason_check/.test(await fails(A, "update leads set status = 'lost' where id = $1", [L2]) ?? ""), "lost needs a reason");
ok((await as(A, "update leads set status = 'lost', lost_reason = 'Bought elsewhere' where id = $1", [L2])).affectedRows === 1, "lost with reason ok");
const statusLog = await one("select note, created_by from lead_interactions where lead_id = $1 and kind = 'status_change'", [L2]);
ok(statusLog?.note === "new → lost: Bought elsewhere" && statusLog.created_by === A, "status change logged on the timeline", JSON.stringify(statusLog));
ok(/leads_status_check/.test(await fails(A, "update leads set status = 'hot' where id = $1", [L1]) ?? ""), "unknown status rejected");

console.log("\nCSV import (ON CONFLICT DO NOTHING)");
// L2's phone belongs to a lead the telecaller can't see; Imp3 duplicates Imp2 inside the same batch.
const imported = await as(B, `insert into leads (org_id, full_name, phone, created_by) values
  ($1, 'Imp1', '+91 99000 00102', $2), ($1, 'Imp2', '99000 00555', $2), ($1, 'Imp3', '9900000555', $2), ($1, 'Imp4', null, $2), ($1, 'Imp5', null, $2)
  on conflict (org_id, phone_normalized) do nothing returning full_name`, [orgA, B]);
const names = imported.rows.map((r) => r.full_name).sort().join(",");
ok(names === "Imp2,Imp4,Imp5", "skips existing and in-batch duplicates, keeps leads without phone", names);
ok(/leads_source_check/.test(await fails(A, "update leads set source = 'Meta Ads' where id = $1", [L1]) ?? ""), "unknown source rejected");

console.log("\nInteractions, requirements, deals");
await as(B, "insert into lead_interactions (org_id, lead_id, kind, outcome, note, next_follow_up_at, created_by) values ($1, $2, 'call', 'connected', 'Wants east facing', '2026-12-01 11:00+05:30', $3)", [orgA, L1, B]);
const after = await one("select last_contacted_at, next_follow_up_at from leads where id = $1", [L1]);
ok(!!after.last_contacted_at, "call sets last_contacted_at");
ok(new Date(after.next_follow_up_at).toISOString() === "2026-12-01T05:30:00.000Z", "call sets next follow-up", String(after.next_follow_up_at));
ok(!!(await fails(B, "insert into lead_interactions (org_id, lead_id, kind, created_by) values ($1, $2, 'note', $3)", [orgA, L2, B])), "telecaller cannot log on unassigned lead");
ok((await as(B, "update lead_interactions set note = 'edited'")).affectedRows === 0, "interactions are append-only");
ok(!(await fails(B, "insert into requirements (org_id, lead_id, intent, bhk_min, bhk_max, budget_min, budget_max, localities) values ($1, $2, 'buy', 3, 3, 14000000, 17000000, '{Whitefield}')", [orgA, L1])), "telecaller adds requirement on own lead");
ok(!!(await fails(A, "insert into requirements (org_id, lead_id, budget_min, budget_max) values ($1, $2, 200, 100)", [orgA, L1])), "budget min > max rejected");
const orgB = (await one("select org_id from organization_members where user_id = $1 and role = 'owner'", [B])).org_id;
ok(/foreign key/.test(await fails(B, "insert into requirements (org_id, lead_id) values ($1, $2)", [orgB, L1]) ?? ""), "child row must use the lead's own org");
ok(!(await fails(A, "insert into deals (org_id, lead_id, deal_value, token_amount, commission_pct) values ($1, $2, 15500000, 200000, 2)", [orgA, L1])), "owner records a deal");
ok((await as(B, "select id from deals")).rows.length === 1, "telecaller sees deal on own lead");
ok((await as(C, "select id from deals")).rows.length === 0, "outsider sees no deals");

console.log("\nProperties and public listings");
const P1 = "00000000-0000-4000-8000-0000000000f1";
const P2 = "00000000-0000-4000-8000-0000000000f2";
await as(A, `insert into properties (id, org_id, title, property_type, city, price, status, is_public, created_by) values
  ($1, $3, 'Public flat', 'apartment', 'Bengaluru', 23500000, 'available', true, $4),
  ($2, $3, 'Draft flat', 'apartment', 'Bengaluru', 9000000, 'draft', false, $4)`, [P1, P2, orgA, A]);
await as(A, "insert into property_private (property_id, org_id, owner_name, owner_phone, commission_pct) values ($1, $2, 'Owner', '9900000999', 2)", [P1, orgA]);
ok((await as("anon", "select title from properties")).rows.length === 0, "anon reads nothing straight from the properties table");
const cProps = (await as(C, "select title from properties")).rows.map((r) => r.title);
ok(cProps.includes("Public flat") && !cProps.includes("Draft flat"), "signed-in people read only public available listings", JSON.stringify(cProps));
ok((await as("anon", "select * from property_private")).rows.length === 0, "anon cannot see owner contact");
ok((await as(C, "select * from property_private")).rows.length === 0, "outsider cannot see owner contact");
ok((await as(B, "select owner_phone from property_private")).rows.length === 1, "team member sees owner contact");
ok(/properties_property_type_check/.test(await fails(A, "insert into properties (org_id, title, property_type, city, price, created_by) values ($1, 'x', 'castle', 'Bengaluru', 1, $2)", [orgA, A]) ?? ""), "unknown property type rejected");
ok(/foreign key/.test(await fails(C, "insert into leads (org_id, full_name, property_id, created_by) values ($1, 'x', $2, $3)", [orgC, P1, C]) ?? ""), "lead cannot point at another org's property");
await as(A, "update leads set property_id = $1 where id = $2", [P1, L1]);
await as(A, "delete from properties where id = $1", [P1]);
const l1 = await one("select property_id, org_id from leads where id = $1", [L1]);
ok(l1.property_id === null && l1.org_id === orgA, "deleting a property clears lead.property_id but keeps org_id");

console.log("\nVisits");
ok(!(await fails(B, "insert into visits (org_id, lead_id, scheduled_for, created_by) values ($1, $2, now(), $3)", [orgA, L1, B])), "telecaller schedules visit for own lead");
ok(!!(await fails(B, "insert into visits (org_id, lead_id, scheduled_for, created_by) values ($1, $2, now(), $3)", [orgA, L2, B])), "telecaller cannot schedule for unassigned lead");
ok(/visits_status_check/.test(await fails(A, "update visits set status = 'done' where org_id = $1", [orgA]) ?? ""), "unknown visit status rejected");

console.log("\nStorage");
ok(!(await fails(B, "insert into storage.objects (bucket_id, name) values ('documents', $1)", [`${orgA}/agreements/sale.pdf`])), "member uploads document to own org folder");
ok(!!(await fails(C, "insert into storage.objects (bucket_id, name) values ('documents', $1)", [`${orgA}/x.pdf`])), "outsider cannot upload to another org folder");
ok(!!(await fails(A, "insert into storage.objects (bucket_id, name) values ('documents', 'no-org-folder.pdf')")), "path without org folder rejected");
ok((await as(C, "select name from storage.objects where bucket_id = 'documents'")).rows.length === 0, "outsider cannot list documents");
ok((await as(B, "delete from storage.objects where bucket_id = 'documents'")).affectedRows === 0, "telecaller cannot delete documents");
ok((await as(A, "delete from storage.objects where bucket_id = 'documents'")).affectedRows === 1, "owner deletes document");
ok((await one("select public from storage.buckets where id = 'documents'")).public === false, "documents bucket is private");

console.log("\nAgent sites and website inquiries");
ok(!(await fails(A, "update organizations set slug = 'ravi' where id = $1", [orgA])), "owner claims a slug");
ok(/organizations_slug_reserved_check/.test(await fails(A, "update organizations set slug = 'www' where id = $1", [orgA]) ?? ""), "reserved slug rejected");
ok(!!(await fails(B, "update organizations set slug = 'bsite' where id = $1", [orgA])) || (await one("select slug from organizations where id = $1", [orgA])).slug === "ravi", "telecaller cannot change the agency slug");
const site = (await as("anon", "select * from get_agent_site('Ravi')")).rows;
ok(site.length === 1 && site[0].org_id === orgA && !("plan" in site[0]), "anon reads public agent profile by slug");
ok((await as("anon", "select * from get_agent_site('nobody')")).rows.length === 0, "unknown slug returns nothing");
const P3 = "00000000-0000-4000-8000-0000000000f3";
await as(A, "insert into properties (id, org_id, title, property_type, city, price, status, is_public, created_by) values ($1, $2, 'Site flat', 'apartment', 'Bengaluru', 9500000, 'available', true, $3)", [P3, orgA, A]);
ok(!(await fails("anon", "select submit_inquiry('ravi', 'Meena Iyer', '98860 11122', 'Is the flat still available?', $1)", [P3])), "anon submits an inquiry");
const inquiry = await one("select id, source, status, property_id, created_by, next_follow_up_at <= now() as due from leads where org_id = $1 and phone_normalized = '+919886011122'", [orgA]);
ok(inquiry?.source === "website" && inquiry.status === "new" && inquiry.property_id === P3 && inquiry.created_by === null && inquiry.due === true, "inquiry becomes a new website lead, due for a call now", JSON.stringify(inquiry));
ok(!(await fails("anon", "select submit_inquiry('ravi', 'Meena', '+91 9886011122', 'Calling again')")), "repeat inquiry accepted");
ok((await one("select count(*)::int as n from leads where org_id = $1 and phone_normalized = '+919886011122'", [orgA])).n === 1, "repeat inquiry does not create a duplicate lead");
ok((await one("select count(*)::int as n from lead_interactions where lead_id = $1 and kind = 'note'", [inquiry.id])).n === 2, "each inquiry is noted on the lead");
ok(/valid phone/.test(await fails("anon", "select submit_inquiry('ravi', 'X', '123')") ?? ""), "inquiry with bad phone rejected");
ok(/does not exist/.test(await fails("anon", "select submit_inquiry('nobody', 'X', '9886011199')") ?? ""), "inquiry to unknown site rejected");
ok(!!(await fails("anon", "insert into leads (org_id, full_name) values ($1, 'direct')", [orgA])), "anon still cannot insert leads directly");

console.log("\nMessage templates");
ok(!(await fails(B, "insert into message_templates (org_id, name, body) values ($1, 'Intro', 'Hi {name}')", [orgA])), "member adds a template");
ok((await as(C, "select * from message_templates")).rows.length === 0, "outsider cannot read templates");
ok((await as(B, "update message_templates set body = 'x'")).affectedRows === 0, "telecaller cannot edit templates");
ok((await as(A, "update message_templates set body = 'Hello {name}'")).affectedRows === 1, "owner edits template");

console.log("\nPlatform admin");
ok(/Only Brix4 admins/.test(await fails(A, "select admin_overview()") ?? ""), "agency owner cannot open the admin overview");
ok(/Only Brix4 admins/.test(await fails(B, "select * from admin_agencies()") ?? ""), "member cannot list all agencies");
ok(!!(await fails("anon", "select * from admin_users()")), "anon cannot list users");
ok(!!(await fails(A, "insert into platform_admins (user_id) values ($1)", [A])), "nobody can make themselves admin");
ok((await as(A, "select is_platform_admin() as v")).rows[0].v === false, "owner is not an admin");
ok(!!(await fails(A, "update organizations set subscription_status = 'active', plan = 'pro' where id = $1", [orgA])), "owner cannot change their own plan or status");
ok(/Only Brix4 admins/.test(await fails(A, "select admin_update_subscription($1, 'pro', 'active')", [orgA]) ?? ""), "owner cannot call the admin plan update");

await db.query("insert into platform_admins (user_id) values ($1)", [C]);
ok((await as(C, "select is_platform_admin() as v")).rows[0].v === true, "admin row makes C an admin");
const overview = (await as(C, "select admin_overview() as o")).rows[0].o;
ok(overview.agencies >= 3 && overview.leads >= 1 && overview.listings >= 1, "admin sees platform totals", JSON.stringify(overview).slice(0, 200));
const agencies = (await as(C, "select * from admin_agencies()")).rows;
const rowA = agencies.find((r) => r.id === orgA);
ok(!!rowA && Number(rowA.members) >= 2 && Number(rowA.leads) >= 1, "admin lists every agency with team and lead counts");
ok((await as(C, "select * from admin_users()")).rows.length >= 3, "admin lists users");
ok((await as(C, "select * from admin_listings(p_org => $1)", [orgA])).rows.length >= 1, "admin lists another agency's listings");
ok((await as(C, "select * from admin_agency_members($1)", [orgA])).rows.length >= 2, "admin sees an agency's team");
ok(!(await fails(C, "select admin_update_subscription($1, 'pro', 'active', now() + interval '30 days', 'Paid by UPI')", [orgA])), "admin changes plan and status");
const subA = await one("select plan, subscription_status, admin_notes from organizations where id = $1", [orgA]);
ok(subA.plan === "pro" && subA.subscription_status === "active" && subA.admin_notes === "Paid by UPI", "plan change is saved");
ok(/subscription_status_check/.test(await fails(C, "select admin_update_subscription($1, 'pro', 'bogus')", [orgA]) ?? ""), "unknown status rejected");
ok((await as(A, "select subscription_status from organizations where id = $1", [orgA])).rows[0].subscription_status === "active", "owner can read their own status");

await as(C, "select admin_update_subscription($1, 'pro', 'suspended')", [orgA]);
ok((await as("anon", "select * from get_agent_site('ravi')")).rows.length === 0, "suspended agency's site goes offline");
await as(C, "select admin_update_subscription($1, 'pro', 'active')", [orgA]);
ok((await as("anon", "select * from get_agent_site('ravi')")).rows.length === 1, "site is back after reactivating");
await db.query("delete from platform_admins where user_id = $1", [C]);

console.log("\nActivity and listing location");
ok(!(await fails(B, "select record_activity('web', 'Bengaluru', 'Karnataka', 'IN')")), "user records activity");
const seen = await one("select last_platform, last_city, last_country, last_seen_at is not null as seen from profiles where id = $1", [B]);
ok(seen.seen && seen.last_platform === "web" && seen.last_city === "Bengaluru" && seen.last_country === "IN", "activity saved", JSON.stringify(seen));
await as(B, "select record_activity('android')");
ok((await one("select last_platform, last_city from profiles where id = $1", [B])).last_city === "Bengaluru", "phone activity keeps the last known city");
ok(!!(await fails("anon", "select record_activity('web', 'X')")), "anon cannot record activity");
ok(!(await fails(A, "update properties set latitude = 12.97, longitude = 77.75 where id = $1", [P3])), "member saves listing location");
ok(/properties_lat_lng_together/.test(await fails(A, "update properties set latitude = 12.97, longitude = null where id = $1", [P3]) ?? ""), "latitude without longitude rejected");


console.log("\nTeam invites and performance");
ok(!(await fails(A, "insert into org_invites (org_id, email, role) values ($1, 'neha@example.com', 'telecaller')", [orgA])), "owner invites a teammate");
ok(!!(await fails(B, "insert into org_invites (org_id, email, role) values ($1, 'x@example.com', 'telecaller')", [orgA])), "telecaller cannot invite");
ok(!!(await fails(C, "insert into org_invites (org_id, email, role) values ($1, 'y@example.com', 'telecaller')", [orgA])), "another agency cannot invite into this one");
ok(!!(await fails(A, "insert into org_invites (org_id, email, role) values ($1, 'z@example.com', 'owner')", [orgA])), "invites cannot make owners");
ok((await as(B, "select * from org_invites")).rows.length === 0, "telecaller cannot see invites");
const invite = await one("select token from org_invites where email = 'neha@example.com'");
const shown = (await as("anon", "select * from get_invite($1)", [invite.token])).rows[0];
ok(shown?.role === "telecaller" && !shown.accepted, "invite page shows agency and role", JSON.stringify(shown));
// A new signup with the invited email joins the agency instead of getting its own.
const N = "00000000-0000-4000-8000-0000000000e1";
await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'Neha@Example.com', '{"full_name":"Neha"}')`, [N]);
const nMembers = (await db.query("select org_id, role from organization_members where user_id = $1", [N])).rows;
ok(nMembers.length === 1 && nMembers[0].org_id === orgA && nMembers[0].role === "telecaller", "invited signup joins the agency", JSON.stringify(nMembers));
// An existing user accepts with the matching email only.
await as(A, "insert into org_invites (org_id, email, role) values ($1, 'c@example.com', 'field_agent')", [orgA]);
const cInvite = await one("select token from org_invites where org_id = $1 and accepted_at is null", [orgA]);
ok(/Sign in with that email/.test((await fails(N, "select accept_invite($1)", [cInvite.token])) ?? ""), "wrong account cannot accept");
ok(!(await fails(C, "select accept_invite($1)", [cInvite.token])), "invited user accepts");
ok((await one("select role from organization_members where org_id = $1 and user_id = $2", [orgA, C]))?.role === "field_agent", "accepted user joins with the invited role");
ok(!(await fails(C, "select accept_invite($1)", [cInvite.token])), "accepting twice is harmless");
const perf = (await as(A, "select * from team_performance($1, now() - interval '30 days')", [orgA])).rows;
ok(perf.length >= 3 && perf.some((r) => r.user_id === A && r.role === "owner"), "owner sees team performance", String(perf.length));
ok(/Only owners and managers/.test((await fails(B, "select * from team_performance($1, now())", [orgA])) ?? ""), "telecaller cannot see team performance");
ok(/Only owners and managers/.test((await fails(A, "select * from team_performance($1, now())", [orgC])) ?? ""), "owner cannot see another agency's team");
await as(A, "delete from organization_members where org_id = $1 and user_id = $2", [orgA, C]);
ok(!(await fails(A, "update properties set state = 'Karnataka' where id = $1", [P3])), "listing state saved");

console.log("\nProperty portal");
const P4 = "00000000-0000-4000-8000-0000000000f4";
const VIS = "00000000-0000-4000-8000-0000000000c9"; // a signed-in visitor of brix4.com with nothing else on the account
await db.query("insert into auth.users (id, email) values ($1, 'visitor@example.com')", [VIS]);
await as(A, "insert into properties (id, org_id, title, property_type, city, price, status, is_public, created_by) values ($1, $2, 'Public flat', 'apartment', 'Bengaluru', 23500000, 'available', true, $3)", [P4, orgA, A]);
await as(A, "update properties set listing_kind = 'sale', bedrooms = 3, locality = 'Whitefield', state = 'Karnataka' where id in ($1, $2)", [P4, P3]);
const search = (await as("anon", "select * from portal_search(p_city => 'bengaluru', p_kind => 'sale')")).rows;
ok(search.length === 2 && search.every((r) => r.agency_slug === "ravi") && Number(search[0].total_count) === 2, "anon searches public listings across agencies", JSON.stringify(search.map((r) => r.title)));
ok(!search.some((r) => r.title === "Draft flat"), "draft listings stay off the portal");
ok(!("owner_phone" in search[0]) && !("commission_pct" in search[0]), "owner details never reach the portal");
const cheap = (await as("anon", "select title from portal_search(p_sort => 'price_low', p_max => 10000000)")).rows;
ok(cheap.length === 1 && cheap[0].title === "Site flat", "budget filter and price sort", JSON.stringify(cheap));
ok((await as("anon", "select * from portal_search(p_q => 'whitefield', p_bhk => 3)")).rows.length === 2, "locality search with BHK");
ok((await as("anon", "select * from portal_search(p_kind => 'rent')")).rows.length === 0, "rent filter");
ok((await as("anon", "select * from portal_listing($1)", [P4])).rows[0]?.agency_name === "Gowda Realty", "listing page shows the agency");
ok((await as("anon", "select * from portal_listing($1)", [P2])).rows.length === 0, "draft listing has no portal page");
ok((await as("anon", "select * from portal_cities()")).rows.some((r) => r.city === "Bengaluru"), "portal lists cities");
ok(!(await fails(VIS, "select submit_portal_inquiry($1, 'Arjun Rao', '97400 55511', 'Want to visit Sunday')", [P4])), "portal visitor contacts the agent");
const pLead = await one("select l.source, l.property_id, l.org_id, (select note from lead_interactions i where i.lead_id = l.id order by created_at desc limit 1) as note from leads l where phone_normalized = '+919740055511'");
ok(pLead?.org_id === orgA && pLead.property_id === P4 && pLead.source === "website" && /Brix4 portal inquiry about Public flat/.test(pLead.note), "portal inquiry becomes that agency's lead", JSON.stringify(pLead));
ok(/no longer available/.test((await fails(VIS, "select submit_portal_inquiry($1, 'X', '9740055599')", [P2])) ?? ""), "cannot enquire on a draft listing");
await db.query("update organizations set subscription_status = 'suspended' where id = $1", [orgA]);
ok((await as("anon", "select * from portal_search()")).rows.every((r) => r.agency_slug !== "ravi"), "suspended agency's listings leave the portal");
ok(/no longer available/.test((await fails(VIS, "select submit_portal_inquiry($1, 'X', '9740055598')", [P4])) ?? ""), "suspended agency gets no portal leads");
await db.query("update organizations set subscription_status = 'active' where id = $1", [orgA]);

console.log("\nLeads from 99acres and other portals");
const key = (await as(A, "select get_inbound_key($1) as k", [orgA])).rows[0].k;
ok(key?.length === 64, "owner gets a lead import key");
ok((await as(A, "select get_inbound_key($1) as k", [orgA])).rows[0].k === key, "same key on the next visit");
ok(/Only owners and managers/.test((await fails(B, "select get_inbound_key($1)", [orgA])) ?? ""), "telecaller cannot see the key");
ok(/Only owners and managers/.test((await fails(C, "select get_inbound_key($1)", [orgA])) ?? ""), "another agency cannot see the key");
ok((await as(A, "select * from lead_inbound_keys")).rows.length === 0, "keys table is not readable directly");
ok(!(await fails("anon", "select inbound_lead($1, 'Farhan', '+91 99887 76655', 'f@example.com', '3BHK in HSR', '99acres')", [key])), "99acres lead posted with the key");
const inLead = await one("select source, email, org_id, next_follow_up_at <= now() as due from leads where phone_normalized = '+919988776655'");
ok(inLead?.org_id === orgA && inLead.source === "99acres" && inLead.email === "f@example.com" && inLead.due, "imported lead lands in the agency, due now", JSON.stringify(inLead));
ok(!(await fails("anon", "select inbound_lead($1, 'Farhan', '9988776655', null, 'Again', '99acres')", [key])), "repeat import is merged");
ok(Number((await one("select count(*) as n from leads where phone_normalized = '+919988776655'")).n) === 1, "no duplicate lead");
await as("anon", "select inbound_lead($1, '', '9988700001', null, null, 'tiktok')", [key]);
ok((await one("select source, full_name from leads where phone_normalized = '+919988700001'"))?.source === "other", "unknown source saved as other");
ok(/Unknown lead import address/.test((await fails("anon", "select inbound_lead('nope', 'X', '9988700002')")) ?? ""), "wrong key rejected");
const newKey = (await as(A, "select get_inbound_key($1, true) as k", [orgA])).rows[0].k;
ok(newKey !== key && /Unknown lead import address/.test((await fails("anon", "select inbound_lead($1, 'X', '9988700003')", [key])) ?? ""), "new key turns the old address off");


console.log("\nPortal phase 1");
ok(!(await fails(A, "update organizations set state = 'Karnataka', about = 'Whitefield specialists since 2010' where id = $1", [orgA])), "owner saves agency state and about");
ok(!(await fails(A, "update properties set amenities = '{gym,pool}', video_url = 'https://youtu.be/x', deposit = 100000, pets_allowed = true where id = $1", [P4])), "member saves amenities, video, deposit, pets");
ok(!!(await fails(A, "update properties set video_url = 'javascript:alert(1)' where id = $1", [P4])), "only https video links");
await as(A, "update properties set verified_at = now(), reviewed_at = now() where id = $1", [P4]);
ok((await one("select verified_at from properties where id = $1", [P4])).verified_at === null, "agency cannot verify its own listing");
ok(!!(await fails(A, "update organizations set verified_at = now() where id = $1", [orgA])), "agency cannot verify itself");
const byAmenity = (await as("anon", "select title from portal_search(p_amenities => '{gym}', p_pets => true)")).rows;
ok(byAmenity.length === 1 && byAmenity[0].title === "Public flat", "amenity and pets filters", JSON.stringify(byAmenity));
ok((await as("anon", "select * from portal_search(p_ids => array[$1]::uuid[])", [P4])).rows.length === 1, "fetch by ids for the shortlist");
ok((await as("anon", "select * from portal_search(p_since => now() + interval '1 hour')")).rows.length === 0, "new-since filter");
ok((await as("anon", "select * from portal_search(p_agency => 'ravi')")).rows.length >= 2, "listings of one agency");
ok((await as("anon", "select * from portal_search(p_verified => true)")).rows.length === 0, "verified filter before verification");
const similar = (await as("anon", "select portal_similar($1) as id", [P4])).rows.map((r) => r.id);
ok(similar.length === 0 || !similar.includes(P4), "similar listings exclude the listing itself", JSON.stringify(similar));
const detail = (await as(VIS, "select * from portal_listing($1)", [P4])).rows[0];
ok(detail?.amenities?.includes("gym") && Number(detail.deposit) === 100000 && detail.agency_verified === false, "listing page has the new details", JSON.stringify(detail).slice(0, 200));
ok((await as("anon", "select * from portal_localities('Bengaluru')")).rows.some((r) => r.locality === "Whitefield"), "locality stats for city pages");
ok((await as("anon", "select * from portal_sitemap()")).rows.some((r) => r.kind === "listing" && r.key === P4), "sitemap lists the listing");
ok((await as("anon", "select * from portal_agency('ravi')")).rows[0]?.about === "Whitefield specialists since 2010", "agency profile");

// Reviews: only people who contacted the agency.
ok(/Only people who have contacted/.test((await fails("anon", "select submit_agency_review('ravi', 'Stranger', '9000011111', 5)")) ?? ""), "strangers cannot review");
ok(!(await fails("anon", "select submit_agency_review('ravi', 'Arjun Rao', '97400 55511', 4, 'Quick to show the flat')")), "a buyer who enquired reviews the agency");
await as("anon", "select submit_agency_review('ravi', 'Arjun Rao', '+919740055511', 5, 'Updated')");
const reviews = (await as("anon", "select * from agency_public_reviews('ravi')")).rows;
ok(reviews.length === 1 && reviews[0].rating === 5 && reviews[0].reviewer === "Arjun R." && !("reviewer_phone" in reviews[0]), "one review per phone, name shortened, phone hidden", JSON.stringify(reviews));
ok(Number((await as("anon", "select * from portal_listing($1)", [P4])).rows[0].agency_reviews) === 1, "listing shows the agency's rating");
ok(!!(await fails("anon", "insert into agency_reviews (org_id, rating, reviewer_name, reviewer_phone) values ($1, 5, 'x', '9000000000')", [orgA])), "no direct review writes");

// Reports and moderation.
ok(!(await fails("anon", "select report_listing($1, 'sold_or_rented', 'Sold last week')", [P4])), "visitor reports a listing");
ok(!!(await fails("anon", "select report_listing($1, 'bogus')", [P4])), "unknown report reason rejected");
ok((await as("anon", "select * from listing_reports")).rows.length === 0, "reports are private");
ok(/permission|admin/i.test((await fails(A, "select admin_moderate_listing($1, 'verify')", [P4])) ?? ""), "agency cannot use staff moderation");
await db.query("insert into platform_admins (user_id) values ($1)", [C]);
ok((await as(C, "select * from admin_listings(p_queue => 'reported')")).rows.some((r) => r.id === P4 && Number(r.open_reports) === 1), "staff see reported listings");
ok((await as(C, "select * from admin_listings(p_queue => 'unreviewed')")).rows.some((r) => r.id === P4), "staff review queue");
ok((await as(C, "select * from admin_reports()")).rows.length === 1, "staff see open reports");
await as(C, "select admin_moderate_listing($1, 'verify')", [P4]);
ok((await as("anon", "select * from portal_search(p_verified => true)")).rows.some((r) => r.id === P4 && r.verified), "verified badge shows on the portal");
await as(C, "select admin_verify_agency($1, true)", [orgA]);
ok((await as("anon", "select * from portal_agency('ravi')")).rows[0]?.verified === true, "verified agency");
ok((await as(C, "select * from admin_agencies()")).rows.find((r) => r.id === orgA)?.verified === true, "admin agency list shows verified");
ok((await as("anon", "select * from portal_search(p_city => 'bengaluru', p_locality => ' whitefield ')")).rows.some((r) => r.id === P4), "locality filter ignores case and spaces");
await as(A, "insert into properties (id, org_id, title, property_type, city, locality, price, bedrooms, area_sqft, listing_kind, status, is_public, created_by) values ('00000000-0000-4000-8000-0000000000f5', $1, 'Same flat again', 'apartment', 'Bengaluru', 'Whitefield', 23600000, 3, null, 'sale', 'available', true, $2)", [orgA, A]);
const dups = (await as(C, "select * from admin_duplicates()")).rows.map((r) => r.id);
ok(dups.includes(P4) && dups.includes("00000000-0000-4000-8000-0000000000f5"), "staff see likely duplicates", JSON.stringify(dups));
await as(C, "select admin_moderate_listing($1, 'hide')", ["00000000-0000-4000-8000-0000000000f5"]);
ok((await as("anon", "select * from portal_listing('00000000-0000-4000-8000-0000000000f5')")).rows.length === 0, "hidden listing leaves the portal");
const rv = (await as(C, "select * from admin_agency_reviews()")).rows[0];
await as(C, "select admin_hide_review($1, true)", [rv.id]);
ok((await as("anon", "select * from agency_public_reviews('ravi')")).rows.length === 0, "staff can hide a review");
await db.query("delete from platform_admins where user_id = $1", [C]);

// Campaigns
ok(!(await fails(A, "insert into campaigns (org_id, title, source, budget, started_on) values ($1, 'Diwali 99acres', '99acres', 15000, current_date - 30)", [orgA])), "owner adds a campaign");
ok(!!(await fails(B, "insert into campaigns (org_id, title, source) values ($1, 'x', 'facebook')", [orgA])), "telecaller cannot add campaigns");
const camp = (await as(A, "select * from campaign_results($1)", [orgA])).rows[0];
ok(Number(camp?.leads) >= 1, "campaign counts leads from its source", JSON.stringify(camp));

console.log("\nPortal phase 2");
const BUY = "00000000-0000-4000-8000-0000000000c1";
const BUY2 = "00000000-0000-4000-8000-0000000000c2";
await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'buyer@example.com', '{"full_name":"Kavya Rao","account_type":"buyer"}'), ($2, 'buyer2@example.com', null)`, [BUY, BUY2]);
ok(!(await one("select 1 as x from organization_members where user_id = $1", [BUY])), "buyer sign-up creates no agency");
ok(!(await fails(BUY, "insert into buyer_shortlist (user_id, property_id) values ($1, $2)", [BUY, P4])), "buyer shortlists a home");
ok(!!(await fails(BUY2, "insert into buyer_shortlist (user_id, property_id) values ($1, $2)", [BUY, P4])), "cannot write another buyer's shortlist");
ok((await as(BUY2, "select * from buyer_shortlist")).rows.length === 0, "shortlists are private");
ok(!(await fails(BUY, "insert into buyer_searches (user_id, query, label, filters, last_alerted_at) values ($1, '?city=Bengaluru&kind=sale', 'Homes for sale in Bengaluru', '{\"city\":\"Bengaluru\",\"kind\":\"sale\",\"amenities\":[]}', now() - interval '3 days')", [BUY])), "buyer saves a search");
ok(!!(await fails(BUY, "update buyer_searches set last_alerted_at = now() where user_id = $1", [BUY])), "buyer cannot fake alert times");
ok((await as(BUY, "update buyer_searches set alerts = true where user_id = $1", [BUY])).affectedRows === 1, "buyer can switch alerts");
// Make P4's listing look new since the last alert.
await db.query("update buyer_searches set last_alerted_at = now() - interval '3 days' where user_id = $1", [BUY]);
await db.query("update properties set created_at = now() - interval '1 day' where id = $1", [P4]);
const queued = (await one("select public.queue_search_alerts() as n")).n;
ok(queued >= 1, "daily job queues a saved-search alert", String(queued));
const alertMail = await one("select * from email_outbox where kind = 'search_alert' and to_email = 'buyer@example.com'");
ok(!!alertMail && alertMail.html.includes("/property/" + P4) && alertMail.html.includes("unsubscribe"), "alert email links the home and has an unsubscribe link");
ok(!!alertMail && alertMail.html.includes("brix4-mark.png") && alertMail.html.includes("background:#183475") && !alertMail.html.includes("background:#1d3a8a"), "alert email uses the branded frame and button");
ok((await one("select public.queue_search_alerts() as n")).n === 0, "no repeat alert the same day");
const token = (await one("select unsubscribe_token from buyer_searches where user_id = $1", [BUY])).unsubscribe_token;
ok((await as("anon", "select unsubscribe_search_alert($1) as l", [token])).rows[0].l === "Homes for sale in Bengaluru", "unsubscribe link works without signing in");
ok((await one("select alerts from buyer_searches where user_id = $1", [BUY])).alerts === false, "alert switched off");
ok((await as("anon", "select * from email_outbox")).rows.length === 0 || !!(await fails("anon", "select * from email_outbox")), "outbox is private");
ok(!!(await fails(BUY, "select queue_search_alerts()")), "buyers cannot run the alert job");
ok(!!(await fails(BUY, "select send_queued_emails()")), "buyers cannot send email");
ok((await one("select public.send_queued_emails() as n")).n === 0, "nothing is sent without pg_net and a Resend key");

// Enquiries
const mailsBefore = Number((await one("select count(*) as n from email_outbox where kind = 'new_enquiry'")).n);
ok(!(await fails(BUY, "select submit_portal_inquiry($1, 'Kavya Rao', '98860 22233', 'Is it still available?')", [P4])), "signed-in buyer enquires");
ok((await as(BUY, "select * from buyer_enquiries")).rows.some((r) => r.property_id === P4 && r.agency_name), "enquiry appears in My enquiries");
ok((await as(BUY2, "select * from buyer_enquiries")).rows.length === 0, "enquiries are private");
const mailsAfter = Number((await one("select count(*) as n from email_outbox where kind = 'new_enquiry'")).n);
ok(mailsAfter > mailsBefore, "agency owner gets a new-enquiry email");
await as(A, "update profiles set email_new_enquiries = false where id = $1", [A]);
await as(VIS, "select submit_portal_inquiry($1, 'Someone', '98860 22299')", [P4]);
ok(Number((await one("select count(*) as n from email_outbox where kind = 'new_enquiry'")).n) === mailsAfter, "owner can turn enquiry emails off");
await as(A, "update profiles set email_new_enquiries = true where id = $1", [A]);

// Locality insights
ok(Array.isArray((await as("anon", "select * from portal_locality_trend('Bengaluru', 'Whitefield')")).rows), "anyone reads the locality trend");
const trend = (await as("anon", "select * from portal_locality_trend('Bengaluru', 'Whitefield')")).rows;
ok(trend.every((r) => Number(r.sale_listings) >= 3 || r.sale_price_per_sqft == null), "months with under 3 listings show no price");
ok(!!(await fails("anon", "select submit_locality_review('Bengaluru', 'Whitefield', 'X', 4)")), "must sign in to review a locality");
ok(!!(await fails(BUY, "select submit_locality_review('Bengaluru', 'Nowhere', 'Kavya Rao', 4)")), "unknown locality rejected");
ok(!(await fails(BUY, "select submit_locality_review('Bengaluru', 'Whitefield', 'Kavya Rao', 4, 3, 5, 4, true, 'Good schools, bad traffic')")), "buyer reviews a locality");
await as(BUY, "select submit_locality_review('bengaluru', ' whitefield ', 'Kavya Rao', 5)");
const lr = (await as("anon", "select * from portal_locality_reviews('Bengaluru', 'Whitefield')")).rows;
ok(lr.length === 1 && lr[0].rating === 5 && lr[0].reviewer === "Kavya R.", "one review per person, shown as first name and initial", JSON.stringify(lr));
ok(!!(await fails(BUY, "insert into locality_reviews (user_id, city_key, locality_key, reviewer_name, rating) values ($1, 'x', 'y', 'z', 5)", [BUY])), "no direct locality review writes");

// Projects
const PJ = "00000000-0000-4000-8000-0000000000d1";
ok(!(await fails(B, "insert into projects (id, org_id, name, builder, city, locality, unit_types) values ($1, $2, 'Prestige Lakeside', 'Prestige', 'Bengaluru', 'Whitefield', '[{\"bhk\":2,\"price_min\":8500000,\"price_max\":9800000},{\"bhk\":3,\"price_min\":12500000}]')", [PJ, orgA])), "member adds a project");
ok(!!(await fails(C, "insert into projects (org_id, name, city) values ($1, 'x', 'Bengaluru')", [orgA])), "outsider cannot add projects");
ok(!(await fails(A, "update properties set project_id = $1 where id = $2", [PJ, P4])), "listing linked to its project");
const pj = (await as("anon", "select * from portal_project($1)", [PJ])).rows[0];
ok(pj?.name === "Prestige Lakeside" && pj.listing_ids.includes(P4), "project page lists its homes");
const pjs = (await as("anon", "select * from portal_projects('Bengaluru')")).rows;
ok(pjs.some((p) => p.id === PJ && Number(p.price_min) === 8500000 && p.bhks.join() === "2,3"), "project list shows price range and BHKs", JSON.stringify(pjs));
await as(A, "update projects set is_public = false where id = $1", [PJ]);
ok((await as("anon", "select * from portal_project($1)", [PJ])).rows.length === 0, "hidden project leaves the portal");
await as(A, "update projects set is_public = true where id = $1", [PJ]);
ok((await as("anon", "select * from portal_sitemap()")).rows.some((r) => r.kind === "project" && r.key === PJ), "projects in the sitemap");
await as(B, "delete from projects where id = $1", [PJ]);
ok(!!(await one("select id from projects where id = $1", [PJ])), "telecaller cannot delete projects");


console.log("\nPhase 3: owner listings");
const OWN = "00000000-0000-4000-8000-0000000000a1";
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${OWN}', 'owner@example.com', '{"full_name":"Lakshmi Nair"}')`);
ok(/mobile number/.test((await fails(OWN, "select ensure_owner_account('Lakshmi Nair')")) ?? ""), "owner account needs a mobile number");
const orgO = (await as(OWN, "select ensure_owner_account('Lakshmi Nair', '98450 77777') as o")).rows[0].o;
ok((await one("select kind, plan from organizations where id = $1", [orgO])).kind === "owner", "owner account is an owner-kind organization");
ok((await as(OWN, "select ensure_owner_account() as o")).rows[0].o === orgO, "ensure_owner_account is idempotent");
ok((await as(OWN, "select ensure_my_agency() as o")).rows[0].o !== orgO, "agent app never uses the owner account");
await as(C, "insert into organizations (name, created_by, kind, plan, featured_credits, subscription_status) values ('Sneaky', $1, 'owner', 'enterprise', 99, 'active')", [C]);
const sneaky = await one("select kind, plan, featured_credits, subscription_status from organizations where name = 'Sneaky'");
ok(sneaky.kind === "agency" && sneaky.plan === "pilot" && sneaky.featured_credits === 0 && sneaky.subscription_status === "trial", "users can't give a new organization a plan, credits or owner kind", JSON.stringify(sneaky));
const OP = ["00000000-0000-4000-8000-0000000000a2", "00000000-0000-4000-8000-0000000000a3", "00000000-0000-4000-8000-0000000000a4", "00000000-0000-4000-8000-0000000000a5"];
for (const id of OP.slice(0, 3)) {
  await as(OWN, "insert into properties (id, org_id, title, property_type, listing_kind, city, locality, price, status, is_public, created_by) values ($1, $2, 'Owner flat', 'apartment', 'rent', 'Bengaluru', 'Indiranagar', 45000, 'available', true, $3)", [id, orgO, OWN]);
}
ok(/PLAN_LIMIT/.test((await fails(OWN, "insert into properties (id, org_id, title, property_type, city, price, status, is_public, created_by) values ($1, $2, 'Fourth', 'apartment', 'Bengaluru', 1, 'available', true, $3)", [OP[3], orgO, OWN])) ?? ""), "owners can have 3 live listings");
ok(!(await fails(OWN, "insert into properties (id, org_id, title, property_type, city, price, status, is_public, created_by) values ($1, $2, 'Fourth', 'apartment', 'Bengaluru', 1, 'available', false, $3)", [OP[3], orgO, OWN])), "a 4th can be saved off the site");
ok(/PLAN_LIMIT/.test((await fails(OWN, "update properties set is_public = true where id = $1", [OP[3]])) ?? ""), "and can't go live past the limit");
const ownerRows = (await as("anon", "select * from portal_search(p_posted_by => 'owner')")).rows;
ok(ownerRows.length === 3 && ownerRows.every((r) => r.posted_by === "owner" && r.agency_slug === null), "owner filter shows owner listings, marked Owner", JSON.stringify(ownerRows.map((r) => r.posted_by)));
ok(ownerRows.every((r) => r.agency_phone === null && r.agency_whatsapp === null), "owner's number hidden from signed-out visitors");
ok((await as(BUY, "select * from portal_search(p_posted_by => 'owner')")).rows.every((r) => r.agency_phone === "98450 77777"), "signed-in buyers see the owner's number");
ok((await as("anon", "select * from portal_search(p_posted_by => 'agent')")).rows.every((r) => r.posted_by === "agent"), "agent filter hides owners");
// Saved-search alerts respect "Posted by".
await db.query("update properties set created_at = now() - interval '1 day' where id = any($1)", [OP.slice(0, 3)]);
await db.query("update properties set created_at = now() - interval '1 day' where id = $1", [P4]);
await db.query("insert into buyer_searches (user_id, query, label, filters, last_alerted_at) values ($1, '?city=Bengaluru&postedBy=owner', 'Owner homes', '{\"city\":\"Bengaluru\",\"postedBy\":\"owner\",\"amenities\":[]}', now() - interval '3 days')", [BUY2]);
await db.query("select public.queue_search_alerts()");
const ownerAlert = await one("select html from email_outbox where kind = 'search_alert' and to_email = 'buyer2@example.com'");
ok(!!ownerAlert && ownerAlert.html.includes("/property/" + OP[0]) && !ownerAlert.html.includes("/property/" + P4), "owners-only alert skips agency listings", ownerAlert?.html.slice(0, 200));
ok((await as("anon", "select * from portal_listing($1)", [OP[0]])).rows[0]?.agency_phone === null, "listing page hides the owner's number when signed out");
await as(A, "update organizations set phone = '98450 00001' where id = $1", [orgA]);
ok((await as(BUY, "select * from portal_listing($1)", [P4])).rows[0]?.agency_phone === "98450 00001", "signed-in buyers see the agency's number");

console.log("\nSign in to view a property");
await db.query("update properties set description = 'Corner flat', rera_number = 'PRM/1', hero_image_url = null, media_urls = '{https://x/1.jpg,https://x/2.jpg}', latitude = 12.969712, longitude = 77.749912 where id = $1", [P4]);
{
  // Every column a signed-out caller may see with a value; a new column in the function must be added here on purpose.
  const PREVIEW = ["id", "title", "property_type", "listing_kind", "price", "bedrooms", "area_sqft", "locality", "city", "state", "hero_image_url",
    "verified", "created_at", "updated_at", "agency_name", "agency_slug", "agency_verified", "agency_rating", "agency_reviews", "posted_by", "featured"];
  const filled = (row) => Object.entries(row).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length)).map(([k]) => k);
  const full = (await as(BUY, "select * from portal_listing($1)", [P4])).rows[0];
  const open = (await as("anon", "select * from portal_listing($1)", [P4])).rows[0];
  ok(filled(open).every((k) => PREVIEW.includes(k)), "signed-out property page is only the preview", filled(open).filter((k) => !PREVIEW.includes(k)).join());
  ok(open.title === "Public flat" && open.hero_image_url === "https://x/1.jpg", "preview has the title and main photo");
  ok(full.description === "Corner flat" && full.media_urls.length === 2 && full.rera_number === "PRM/1" && full.latitude === 12.969712, "signed in, everything is there");
  const card = (await as("anon", "select * from portal_search(p_ids => array[$1]::uuid[])", [P4])).rows[0];
  ok(card.agency_phone === null && card.agency_whatsapp === null && card.amenities.length === 0 && card.latitude === 12.97 && card.longitude === 77.75, "signed-out cards have no phone and only the area on the map", JSON.stringify(card));
  ok((await as("anon", "select * from portal_search(p_limit => 200)")).rows.every((r) => r.agency_phone === null && r.agency_whatsapp === null), "no phone on any signed-out card");
  const ag = (await as("anon", "select * from portal_agency('ravi')")).rows[0];
  ok(ag.name && ag.phone === null && ag.whatsapp === null, "agency profile hides the phone when signed out");
  ok((await as(BUY, "select * from portal_agency('ravi')")).rows[0].phone === "98450 00001", "and shows it when signed in");
  ok(/Sign in/.test((await fails("anon", "select submit_portal_inquiry($1, 'Arjun', '97400 55512')", [P4])) ?? ""), "contacting an agent needs sign-in");
  const own = (await as("anon", "select * from agent_site_listings('ravi')")).rows;
  ok(own.some((r) => r.id === P4 && r.description === "Corner flat"), "the agent's own site still shows its listings to everyone");
  await db.query("update organizations set slug = 'lakshmi' where id = $1", [orgO]);
  ok((await as("anon", "select * from agent_site_listings('lakshmi')")).rows.length === 0, "a private owner has no agent site to read");
  await db.query("update organizations set slug = null where id = $1", [orgO]);

  const J = "00000000-0000-4000-8000-0000000000d7";
  await db.query("insert into projects (id, org_id, name, city, description, brochure_url, media_urls, rera_number, latitude, longitude, unit_types) values ($1, $2, 'Lake View', 'Bengaluru', 'Towers', 'https://x/b.pdf', '{https://x/p1.jpg,https://x/p2.jpg}', 'PRM/9', 12.9, 77.7, '[{\"bhk\":2,\"price_min\":8500000}]')", [J, orgA]);
  const PJ_OK = ["id", "name", "builder", "city", "state", "locality", "stage", "possession_date", "unit_types", "hero_image_url", "updated_at", "agency_name", "agency_slug", "agency_verified", "listing_ids"];
  const pjOpen = (await as("anon", "select * from portal_project($1)", [J])).rows[0];
  ok(pjOpen.name === "Lake View" && filled(pjOpen).every((k) => PJ_OK.includes(k)), "signed-out project page is only the preview", filled(pjOpen).filter((k) => !PJ_OK.includes(k)).join());
  ok((await as(BUY, "select * from portal_project($1)", [J])).rows[0].brochure_url === "https://x/b.pdf", "signed in, the project is complete");

  console.log("\nViews and contact taps");
  const leadsOf = async (org) => Number((await one("select count(*) as n from leads where org_id = $1", [org])).n);
  const notesOf = async () => Number((await one("select count(*) as n from lead_interactions where org_id = $1", [orgA])).n);
  let before = await leadsOf(orgA);
  const notes0 = await notesOf();
  await as(VIS, "select record_view('property', $1)", [P4]);
  await as(VIS, "select record_view('property', $1)", [P4]);
  const act = (await as(VIS, "select * from buyer_activity")).rows;
  ok(act.length === 1 && act[0].action === "view" && act[0].times === 2, "a view is kept as the buyer's activity", JSON.stringify(act));
  ok((await leadsOf(orgA)) === before && (await notesOf()) === notes0, "a view alone sends the agent nothing");
  ok((await as(A, "select * from buyer_activity")).rows.length === 0, "agents can't read who viewed");
  ok(!!(await fails(VIS, "insert into buyer_activity (user_id, target_kind, target_id, action) values ($1, 'property', $2, 'call')", [VIS, P4])), "activity can't be written directly");
  await as(A, "select record_view('property', $1)", [P4]);
  ok((await as(A, "select * from buyer_activity")).rows.length === 0, "an agent opening their own listing isn't a buyer");
  ok(!!(await fails("anon", "select record_view('property', $1)", [P4])) && !!(await fails("anon", "select record_contact('property', 'call', $1)", [P4])), "both need sign-in");
  ok(/name and mobile/.test((await fails(VIS, "select record_contact('property', 'call', $1)", [P4])) ?? ""), "contact asks for name and number first");
  await as(VIS, "update profiles set full_name = 'Tara Sen', phone = '9740077701' where id = $1", [VIS]);
  ok((await as(VIS, "select record_contact('property', 'call', $1) as r", [P4])).rows[0].r === true, "tapping Call is recorded");
  const tl = await one("select id, full_name, phone, source, property_id from leads where org_id = $1 and full_name = 'Tara Sen'", [orgA]);
  ok(tl?.phone === "9740077701" && tl.source === "website" && tl.property_id === P4, "the agent gets a lead with name, number, listing and source", JSON.stringify(tl));
  ok(/^Tapped Call on Brix4 about Public flat/.test((await one("select note from lead_interactions where lead_id = $1", [tl?.id])).note), "and what the buyer did");
  ok((await as(VIS, "select record_contact('property', 'call', $1) as r", [P4])).rows[0].r === false && (await as(VIS, "select record_contact('property', 'whatsapp', $1) as r", [P4])).rows[0].r === false, "more taps the same day add nothing");
  ok((await leadsOf(orgA)) === before + 1 && Number((await one("select count(*) as n from lead_interactions where lead_id = $1", [tl.id])).n) === 1, "one lead, one note");
  await db.query("update buyer_activity set last_at = now() - interval '2 days' where user_id = $1", [VIS]);
  await as(VIS, "select record_contact('property', 'whatsapp', $1)", [P4]);
  ok((await leadsOf(orgA)) === before + 1 && Number((await one("select count(*) as n from lead_interactions where lead_id = $1", [tl.id])).n) === 2, "days later it's a new note on the same lead");
  before = await leadsOf(orgA);
  ok((await as(A, "select record_contact('property', 'call', $1) as r", [P4])).rows[0].r === false && (await leadsOf(orgA)) === before, "an agent calling their own listing makes no lead");
  ok(!(await fails(VIS, "select record_contact('project', 'call', $1)", [J])) && !(await fails(VIS, "select record_contact('agency', 'call', null, 'ravi')")), "project and agency pages save the tap too");
  ok((await leadsOf(orgA)) === before, "still the same lead");
  ok(/no longer available/.test((await fails(VIS, "select record_contact('property', 'call', $1)", [P2])) ?? ""), "no lead from a draft listing");
  ok((await as(VIS, "select * from buyer_enquiries")).rows.some((e) => e.message === "Tapped Call" && e.agency_phone === "98450 00001"), "the buyer sees it in My enquiries");
  await db.query("delete from projects where id = $1", [J]);
}
ok(/Sign in/.test((await fails("anon", "select submit_portal_inquiry($1, 'Arjun', '97400 55512')", [OP[0]])) ?? ""), "contacting an owner needs sign-in");
ok(!(await fails(BUY, "select submit_portal_inquiry($1, 'Kavya Rao', '97400 55513', 'Is it pet friendly?')", [OP[0]])), "signed-in buyer contacts the owner");
ok(!!(await one("select id from leads where org_id = $1 and full_name = 'Kavya Rao'", [orgO])), "enquiry lands in the owner's leads");
ok(!!(await one("select id from email_outbox where to_email = 'owner@example.com' and html like '%brix4.com/my-listings%'")), "owner is emailed a brix4.com link");

console.log("\nPhase 3: plans, featured, payments");
ok((await as("anon", "select * from plan_limits")).rows.length === 4 && (await as("anon", "select * from billing_products where active")).rows.length >= 7, "anyone reads plans and prices");
ok(!!(await fails(A, "update billing_products set price_paise = 100")) || Number((await one("select min(price_paise) as m from billing_products")).m) > 100, "users can't change prices");
ok(!!(await fails(A, "select admin_update_product('basic_month', 100, true)")), "only Brix4 staff edit prices");
await as(A, "update properties set featured_until = now() + interval '1 year' where id = $1", [P4]);
ok((await one("select featured_until from properties where id = $1", [P4])).featured_until === null, "agency cannot feature its own listing for free");
ok(/No featured credits/.test((await fails(A, "select use_featured_credit($1)", [P4])) ?? ""), "no credits on the free plan");
const sig = (data, key) => createHmac("sha256", key).update(data).digest("hex");
const KEY = "test_key_secret", HOOK = "test_webhook_secret";
const orderSig = (order, org, product, prop, amount) => sig(`${order}|${org}|${product}|${prop ?? ""}|${amount}`, KEY);
ok(/not set up/.test((await fails(A, "select record_payment_order('order_1', $1, 'basic_month', null, 49900, 'x')", [orgA])) ?? ""), "payments off until Razorpay keys are in Vault");
await db.exec(`create schema if not exists vault; create table if not exists vault.decrypted_secrets (name text, decrypted_secret text);
  insert into vault.decrypted_secrets values ('razorpay_key_secret', '${KEY}'), ('razorpay_webhook_secret', '${HOOK}');`);
ok(!!(await fails(A, "select record_payment_order('order_1', $1, 'basic_month', null, 49900, 'bad')", [orgA])), "order without the server's signature rejected");
ok(/price/.test((await fails(A, "select record_payment_order('order_1', $1, 'basic_month', null, 100, $2)", [orgA, orderSig("order_1", orgA, "basic_month", null, 100)])) ?? ""), "order at the wrong price rejected");
ok(!!(await fails(B, "select record_payment_order('order_1', $1, 'basic_month', null, 49900, $2)", [orgA, orderSig("order_1", orgA, "basic_month", null, 49900)])), "only the agency owner buys a plan");
ok(/agencies/.test((await fails(OWN, "select record_payment_order('order_o', $1, 'basic_month', null, 49900, $2)", [orgO, orderSig("order_o", orgO, "basic_month", null, 49900)])) ?? ""), "private owners don't buy plans");
ok(!(await fails(A, "select record_payment_order('order_1', $1, 'basic_month', null, 49900, $2)", [orgA, orderSig("order_1", orgA, "basic_month", null, 49900)])), "owner records a plan order");
ok(!!(await fails(A, "select confirm_payment('order_1', 'pay_1', 'bad')")), "payment with a bad signature rejected");
ok((await one("select plan from organizations where id = $1", [orgA])).plan === "pro", "plan unchanged until paid");
ok((await as(A, "select confirm_payment('order_1', 'pay_1', $1) as ok", [sig("order_1|pay_1", KEY)])).rows[0].ok === true, "verified payment accepted");
await as(A, "select confirm_payment('order_1', 'pay_1', $1)", [sig("order_1|pay_1", KEY)]);
const paid = await one("select plan, subscription_status, featured_credits, plan_ends_at > now() + interval '29 days' as ends from organizations where id = $1", [orgA]);
ok(paid.plan === "basic" && paid.subscription_status === "active" && paid.featured_credits === 2 && paid.ends, "plan active with its featured credits (once)", JSON.stringify(paid));
ok((await as(A, "select * from org_billing($1)", [orgA])).rows[0]?.listing_limit === 50, "billing shows the plan's listing limit");
ok(!!(await as(A, "select use_featured_credit($1) as u", [P4])).rows[0].u, "owner features a listing with a credit");
ok((await one("select featured_credits from organizations where id = $1", [orgA])).featured_credits === 1, "credit spent");
const top = (await as("anon", "select * from portal_search(p_city => 'Bengaluru')")).rows[0];
ok(top?.id === P4 && top.featured === true, "featured listing comes first", JSON.stringify(top?.title));
ok((await as("anon", "select * from portal_search(p_city => 'Bengaluru', p_sort => 'price_low')")).rows[0]?.id !== P4, "price sort ignores featured");
const before = (await one("select featured_until from properties where id = $1", [P4])).featured_until;
await as(A, "select record_payment_order('order_2', $1, 'featured_week', $2, 19900, $3)", [orgA, P4, orderSig("order_2", orgA, "featured_week", P4, 19900)]);
const hook = (amount) => JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_2", order_id: "order_2", amount, status: "captured" } } } });
ok(!!(await fails("anon", "select razorpay_webhook($1, 'bad')", [hook(19900)])), "webhook with a bad signature rejected");
ok((await as("anon", "select razorpay_webhook($1, $2) as ok", [hook(100), sig(hook(100), HOOK)])).rows[0].ok === false, "underpaid webhook ignored");
ok((await as("anon", "select razorpay_webhook($1, $2) as ok", [hook(19900), sig(hook(19900), HOOK)])).rows[0].ok === true, "webhook marks the featured order paid");
const after7 = (await one("select featured_until from properties where id = $1", [P4])).featured_until;
ok(after7 - before >= 6.9 * 86400000, "paid featuring adds 7 days");
ok((await as(A, "select * from payment_orders")).rows.length === 2 && (await as(C, "select * from payment_orders")).rows.length === 0, "payment history is private to the agency");
ok(!!(await fails(A, "select apply_payment('order_x', 'p', null)")), "nobody calls apply_payment directly");
await db.query("update organizations set plan_ends_at = now() - interval '4 days' where id = $1", [orgA]);
await db.query("select expire_plans()");
ok((await one("select plan from organizations where id = $1", [orgA])).plan === "pilot", "lapsed plan drops to free after 3 days");

console.log("\nPhase 3: WhatsApp");
await as(A, "update organizations set whatsapp_number = '98450 12345' where id = $1", [orgA]);
await as(VIS, "select submit_portal_inquiry($1, 'Ravi', '97400 55520')", [P4]);
ok(Number((await one("select count(*) as n from whatsapp_outbox")).n) === 0, "no WhatsApp messages until it's set up");
await db.exec("insert into vault.decrypted_secrets values ('whatsapp_token', 't'), ('whatsapp_phone_number_id', '1')");
await as(VIS, "select submit_portal_inquiry($1, 'Ravi', '97400 55520', 'Call me')", [P4]);
const wa = await one("select to_phone, template, params from whatsapp_outbox");
ok(wa?.to_phone === "919845012345" && wa.template === "new_enquiry" && wa.params[0] === "Ravi", "new enquiry queued to the agency's WhatsApp", JSON.stringify(wa));
ok(!!(await fails(A, "select * from whatsapp_outbox")) || (await as(A, "select * from whatsapp_outbox")).rows.length === 0, "WhatsApp queue not readable by users");

console.log("\nPhase 4: notifications");
ok((await as(A, "select * from notifications where kind = 'enquiry'")).rows.length > 0, "owner is notified of portal enquiries");
ok((await as(C, "select * from notifications where org_id = $1", [orgA])).rows.length === 0, "notifications are private");
ok(!!(await fails(A, "insert into notifications (user_id, kind, title) values ($1, 'enquiry', 'x')", [A])), "users can't write notifications");
ok(!!(await fails(A, "update notifications set title = 'x' where user_id = $1", [A])), "users can only mark notifications read");
await as(A, "update notifications set read_at = now() where user_id = $1", [A]);
ok((await as(A, "select count(*)::int as n from notifications where read_at is null")).rows[0].n === 0, "mark all read");
const assignLead = (await one("select id from leads where org_id = $1 and full_name = 'Ravi'", [orgA])).id;
await as(A, "update leads set assigned_to = $1 where id = $2", [B, assignLead]);
ok((await as(B, "select * from notifications where kind = 'lead_assigned'")).rows.some((n) => n.link.endsWith(assignLead)), "telecaller is told when a lead is assigned to them");

console.log("\nPhase 4: visit booking");
const now4 = new Date();
const visitAt = new Date(Date.UTC(now4.getUTCFullYear(), now4.getUTCMonth(), now4.getUTCDate() + 2, 5, 30)).toISOString(); // 11:00 IST
const lateAt = new Date(Date.UTC(now4.getUTCFullYear(), now4.getUTCMonth(), now4.getUTCDate() + 2, 17, 30)).toISOString(); // 23:00 IST
ok(/later today/.test((await fails(VIS, "select book_portal_visit($1, 'Meena', '97400 66601', now() - interval '1 day')", [P4])) ?? ""), "visit in the past rejected");
ok(/8 am/.test((await fails(VIS, "select book_portal_visit($1, 'Meena', '97400 66601', $2)", [P4, lateAt])) ?? ""), "visit at night rejected");
ok(!(await fails(VIS, "select book_portal_visit($1, 'Meena', '97400 66601', $2, 'Bringing my parents')", [P4, visitAt])), "visitor books a site visit");
const booked = await one("select v.status, v.scheduled_for, l.full_name, l.status as lead_status from visits v join leads l on l.id = v.lead_id where v.org_id = $1 and l.full_name = 'Meena'", [orgA]);
ok(booked?.status === "scheduled" && new Date(booked.scheduled_for).toISOString() === visitAt && booked.lead_status === "visit_scheduled", "booking shows in Site visits and moves the lead on", JSON.stringify(booked));
ok((await as(A, "select * from notifications where kind = 'visit_booked'")).rows.length === 1, "agency is notified of the booking");
ok(/Sign in/.test((await fails("anon", "select book_portal_visit($1, 'Meena', '97400 66601', $2)", [OP[0], visitAt])) ?? ""), "visits with owners need sign-in");
await as(BUY, "select book_portal_visit($1, 'Kavya Rao', '97400 55513', $2)", [OP[0], visitAt]);
ok((await as(BUY, "select visit_at from buyer_enquiries where visit_at is not null")).rows.length === 1, "buyer sees the booked visit in My enquiries");

console.log("\nPhase 4: rentals");
const R1 = "00000000-0000-4000-8000-0000000000d2";
{ const e = await fails(A, "insert into rentals (id, org_id, property_id, tenant_name, tenant_phone, monthly_rent, deposit, start_date, end_date) values ($1, $2, $3, 'Suresh Kumar', '98860 11122', 45000, 200000, current_date - 360, current_date + 5)", [R1, orgA, P4]); ok(!e, "agent records a rental", e ?? ""); }
ok((await one("select created_by from rentals where id = $1", [R1])).created_by === A, "rental remembers who added it");
ok(!!(await fails(A, "update rentals set reminded_7_at = now() where id = $1", [R1])), "reminder times can't be faked");
ok(!!(await fails(A, "insert into rentals (org_id, tenant_name, monthly_rent, start_date, end_date) values ($1, 'X', 1, current_date, current_date - 1)", [orgA])), "end date must be after start");
ok((await as(C, "select * from rentals")).rows.length === 0, "outsiders can't see rentals");
ok((await as(B, "select * from rentals where id = $1", [R1])).rows.length === 1, "team members see rentals");
await as(B, "update rentals set monthly_rent = 1 where id = $1", [R1]);
ok(Number((await one("select monthly_rent from rentals where id = $1", [R1])).monthly_rent) === 45000, "telecaller can't edit someone else's rental");
const mailsR = Number((await one("select count(*) as n from email_outbox where kind = 'rental_renewal'")).n);
ok((await one("select queue_rental_reminders() as n")).n === 1, "renewal reminder sent for an agreement ending soon");
ok((await as(A, "select * from notifications where kind = 'rental_renewal'")).rows[0]?.title.includes("5 days"), "owner sees 'ends in 5 days'");
ok(Number((await one("select count(*) as n from email_outbox where kind = 'rental_renewal'")).n) > mailsR, "and gets an email");
ok((await one("select queue_rental_reminders() as n")).n === 0, "each reminder is sent once");

console.log("\nPhase 4: chat");
ok(!!(await fails("anon", "select start_chat($1, 'X', '9740000000', 'hi')", [P4])), "chat needs sign-in");
ok(/own listing/.test((await fails(A, "select start_chat($1, 'X', '9740000000', 'hi')", [P4])) ?? ""), "agents can't chat with themselves");
const conv = (await as(BUY, "select start_chat($1, 'Kavya Rao', '97400 55513', 'Is parking included?') as c", [P4])).rows[0].c;
ok(!!conv, "buyer starts a chat");
ok((await as(A, "select body from messages where conversation_id = $1", [conv])).rows[0]?.body === "Is parking included?", "agency owner reads the message");
ok((await as(C, "select * from conversations")).rows.length === 0 && (await as(BUY2, "select * from messages")).rows.length === 0, "others can't read the chat");
ok(!!(await fails(BUY2, "select send_chat_message($1, 'hello')", [conv])), "others can't post in it");
ok(!!(await fails(BUY, "insert into messages (conversation_id, from_buyer, body) values ($1, false, 'fake agent reply')", [conv])), "no direct message writes");
const chatMails = async () => Number((await one("select count(*) as n from email_outbox where kind = 'chat_reply'")).n);
await as(A, "select send_chat_message($1, 'Yes, one covered parking.')", [conv]);
ok((await chatMails()) === 1, "buyer is emailed the reply");
ok((await as(BUY, "select * from notifications where kind = 'message'")).rows.length === 1, "and notified in the app");
await as(A, "select send_chat_message($1, 'Want to visit Sunday?')", [conv]);
ok((await chatMails()) === 1, "no second email while the first reply is unread");
await as(BUY, "select mark_conversation_read($1)", [conv]);
ok((await as(BUY, "select count(*)::int as n from notifications where read_at is null and kind = 'message'")).rows[0].n === 0, "opening the chat clears its notifications");
await as(A, "select send_chat_message($1, 'Sunday 11 works.')", [conv]);
ok((await chatMails()) === 2, "after reading, the next reply is emailed again");
ok((await as(BUY, "select start_chat($1, 'Kavya Rao', '97400 55513', 'Sunday is fine') as c", [P4])).rows[0].c === conv, "same listing continues the same chat");
ok((await as(A, "select * from notifications where kind = 'message'")).rows.some((n) => n.link.endsWith(`/dashboard/messages/${conv}`)), "agency is notified of buyer replies");
const ownerConv = (await as(BUY, "select start_chat($1, 'Kavya Rao', '97400 55513', 'Still available?') as c", [OP[0]])).rows[0].c;
await as(BUY, "select send_chat_message($1, 'Hello?')", [ownerConv]);
ok((await as(OWN, "select * from notifications where kind = 'message'")).rows.some((n) => n.link === `https://brix4.com/my-listings/messages/${ownerConv}`), "private owners get a brix4.com chat link");
ok((await as(OWN, "select * from messages where conversation_id = $1", [ownerConv])).rows.length === 2, "owner reads the chat");

console.log("\npipeline, avatars, shares");
await as(A, "update leads set budget_confirmed = true, location_confirmed = true, timeline = 'within_3_months', status = 'qualified' where id = $1", [L1]);
let q = await one("select lead_score, is_qualified, status from leads where id = $1", [L1]);
ok(q.lead_score === 60 && q.is_qualified === true && q.status === "qualified", "checklist gives score 60 and Qualified", JSON.stringify(q));
await as(A, "update leads set location_confirmed = false, intent_level = 'high', funds_ready = true where id = $1", [L1]);
q = await one("select lead_score, is_qualified from leads where id = $1", [L1]);
ok(q.lead_score === 70 && q.is_qualified === false, "no locality, not qualified even at 70", JSON.stringify(q));
ok(!!(await fails(A, "update leads set lead_score = 100 where id = $1", [L1])), "score can't be written directly");
ok(!!(await fails(A, "update leads set timeline = 'tomorrow' where id = $1", [L1])), "timeline values are checked");
const sharedOrg = (await one("select org_id from leads where id = $1", [L1])).org_id;
const sameOrgProp = (await one("select id from properties where org_id = $1 limit 1", [sharedOrg]))?.id;
if (sameOrgProp) {
  await as(A, "insert into lead_interactions (org_id, lead_id, kind, note, property_id) values ($1, $2, 'whatsapp', 'Shared', $3)", [sharedOrg, L1, sameOrgProp]);
  ok((await one("select count(*)::int as n from lead_interactions where lead_id = $1 and property_id = $2", [L1, sameOrgProp])).n === 1, "share logged with its listing");
}
const otherProp = (await one("select id from properties where org_id <> $1 limit 1", [sharedOrg]))?.id;
if (otherProp) ok(!!(await fails(A, "insert into lead_interactions (org_id, lead_id, kind, note, property_id) values ($1, $2, 'whatsapp', 'x', $3)", [sharedOrg, L1, otherProp])), "can't log another agency's listing");
ok((await one("select public from storage.buckets where id = 'avatars'")).public === true, "avatars bucket is public");
ok(!(await fails(A, "insert into storage.objects (bucket_id, name) values ('avatars', $1)", [`${A}/me.jpg`])), "user uploads own avatar");
ok(!!(await fails(A, "insert into storage.objects (bucket_id, name) values ('avatars', $1)", [`${B}/me.jpg`])), "user can't write someone else's avatar");
ok((await as(B, "update storage.objects set name = name where bucket_id = 'avatars' and name = $1 returning id", [`${A}/me.jpg`])).rows.length === 0, "nor replace it");
ok((await as(B, "delete from storage.objects where bucket_id = 'avatars' and name = $1 returning id", [`${A}/me.jpg`])).rows.length === 0, "nor delete it");
await as(A, "update profiles set avatar_url = 'https://x.supabase.co/storage/v1/object/public/avatars/a/me.jpg' where id = $1", [A]);
ok(!!(await one("select avatar_url from profiles where id = $1", [A])).avatar_url, "avatar url saved on own profile");
ok((await as(A, "update profiles set avatar_url = 'https://evil' where id = $1 returning id", [C])).rows.length === 0, "can't set someone else's photo");
ok(!!(await fails(A, "update profiles set avatar_url = 'javascript:alert(1)' where id = $1", [A])), "photo must be an https link");

console.log("\nPGs and shared rooms");
{
  // Added with triggers off, so plan limits don't get in the way.
  await db.exec("alter table properties disable trigger user");
  const add = (title, type, price, extra = {}) =>
    db.query(
      `insert into properties (org_id, title, property_type, listing_kind, city, locality, price, status, is_public, created_by, pg_for, room_sharing, meals_included)
       values ($1, $2, $3, 'rent', 'Hubballi', 'Vidyanagar', $4, 'available', true, $5, $6, $7, $8)`,
      [orgA, title, type, price, A, extra.for ?? null, extra.rooms ?? null, extra.meals ?? null]
    );
  await add("Women PG", "pg_hostel", 8000, { for: "women", rooms: [2, 3], meals: true });
  await add("Men PG", "pg_hostel", 7000, { for: "men", rooms: [3], meals: false });
  await add("Room for anyone", "shared_room", 12000, { for: "any", rooms: [1] });
  for (const p of [20000, 22000, 24000]) await add("Flat " + p, "apartment", p);
  await db.exec("alter table properties enable trigger user");
  const find = async (args) => (await as("anon", `select * from portal_search(p_city => 'Hubballi', ${args})`)).rows.map((r) => r.title).sort().join();
  ok((await find("p_type => 'shared_living'")) === "Men PG,Room for anyone,Women PG", "PGs and shared rooms are found together");
  ok((await find("p_type => 'pg_hostel'")) === "Men PG,Women PG", "or PGs alone");
  ok((await find("p_pg_for => 'women'")) === "Room for anyone,Women PG", "a women's search leaves out men-only places");
  ok((await find("p_sharing => 3")) === "Men PG,Women PG", "sharing filter");
  ok((await find("p_meals => true")) === "Women PG", "meals filter");
  ok((await find("p_meals => null")).split(",").length === 6, "no filter, everything");
  ok(Number((await as("anon", "select * from portal_localities('Hubballi')")).rows[0].median_rent) === 22000, "one-bed rents stay out of the typical rent");
  ok(Number((await as("anon", "select * from portal_locality_trend('Hubballi')")).rows[0].median_rent) === 22000, "and out of the price trend");
  const estimate = async (args) => (await as("anon", `select * from portal_price_estimate(${args})`)).rows;
  ok((await estimate("'rent', 'Hubballi', 'apartment', 'Vidyanagar', 2")).length === 0, "three similar homes are too few for an estimate");
  await db.exec("alter table properties disable trigger user");
  for (const [p, where, area, kind] of [[26000, "Vidyanagar"], [28000, "Vidyanagar"], [5000000, "Vidyanagar", 1000, "sale"], [6000000, "Vidyanagar", 1000, "sale"], [7000000, "Keshwapur", 1000, "sale"], [8000000, "Keshwapur", 1000, "sale"], [18000000, "Keshwapur", 2000, "sale"]])
    await db.query("insert into properties (org_id, title, property_type, listing_kind, city, locality, price, area_sqft, status, is_public, created_by) values ($1, 'Est', 'apartment', $2, 'Hubballi', $3, $4, $5, 'available', true, $6)", [orgA, kind ?? "rent", where, p, area ?? null, A]);
  await db.query("insert into properties (org_id, title, property_type, listing_kind, city, locality, price, bedrooms, status, is_public, created_by) values ($1, 'Private', 'apartment', 'rent', 'Hubballi', 'Vidyanagar', 900000, 2, 'available', false, $2)", [orgA, A]);
  await db.query("update properties set bedrooms = 2 where city = 'Hubballi' and property_type = 'apartment' and listing_kind = 'rent'");
  await db.exec("alter table properties enable trigger user");
  const [r] = await estimate("'rent', ' hubballi ', 'apartment', 'VIDYANAGAR', 2");
  ok(r?.scope === "locality" && Number(r.homes) === 5 && [r.low, r.middle, r.high].map(Number).join() === "22000,24000,26000", "rent estimate from five public homes in the locality, hidden ones left out", JSON.stringify(r));
  ok((await estimate("'rent', 'Hubballi', 'apartment', 'Vidyanagar', 3")).length === 0, "another BHK gets no figure");
  const [s] = await estimate("'sale', 'Hubballi', 'apartment', 'Vidyanagar', null, 1500");
  ok(s?.scope === "city" && Number(s.homes) === 5 && [s.low, s.middle, s.high].map(Number).join() === "9000000,10500000,12000000", "sale estimate per sq ft, widened to the city", JSON.stringify(s));
  ok((await estimate("'sale', 'Hubballi', 'apartment', 'Vidyanagar'")).length === 0, "no area, no sale estimate");
  ok((await estimate("'rent', 'Hubballi', 'pg_hostel', null, 1")).length === 0, "no estimate for PGs");
  const id = (await one("select id from properties where title = 'Women PG'")).id;
  const [open, full] = [(await as("anon", "select * from portal_listing($1)", [id])).rows[0], (await as(BUY, "select * from portal_listing($1)", [id])).rows[0]];
  ok(open.pg_for === null && open.room_sharing === null && open.meals_included === null, "signed out, the property page leaves them out");
  ok(full.pg_for === "women" && full.room_sharing.join() === "2,3" && full.meals_included === true, "signed in, they are there");
  ok(/pg_for_check/.test((await fails(A, "update properties set pg_for = 'pets' where id = $1", [id])) ?? ""), "unknown group rejected");
  ok(/room_sharing_check/.test((await fails(A, "update properties set room_sharing = '{9}' where id = $1", [id])) ?? ""), "unknown sharing rejected");
  await db.query("delete from email_outbox where kind = 'search_alert'");
  await db.query("delete from buyer_searches where user_id = $1", [BUY2]);
  await db.query(
    `insert into buyer_searches (user_id, query, label, filters, last_alerted_at) values ($1, '?pg', 'PG for men', '{"city":"Hubballi","type":"shared_living","pgFor":"men","sharing":3,"meals":false,"amenities":[]}', now() - interval '3 days')`,
    [BUY2]
  );
  await db.query("select public.queue_search_alerts()");
  const mail = (await one("select html from email_outbox where kind = 'search_alert' and to_email = 'buyer2@example.com'"))?.html ?? "";
  ok(mail.includes("Men PG") && !mail.includes("Women PG") && !mail.includes("Room for anyone"), "email alerts follow the PG filters", mail.slice(0, 200));
}

// Phone notifications
{
  // A stand-in for pg_net: keeps what would have been posted.
  await db.exec(`create schema if not exists net; create table net.posts (url text, body jsonb, headers jsonb);
    create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 1000)
    returns bigint language sql as $f$ insert into net.posts values (url, body, headers) returning 1::bigint $f$;`);
  const [phone, other] = ["phone-".padEnd(40, "a"), "phone-".padEnd(40, "b")];
  const posts = async () => (await db.query("select * from net.posts")).rows;
  const notify = (user, title) => db.query("insert into notifications (user_id, kind, title, body, link) values ($1, 'message', $2, 'Hello', 'https://brix4.com/my-listings')", [user, title]);

  ok(!!(await fails(BUY, "select * from push_tokens")), "phone addresses can't be read");
  ok(!!(await fails("anon", "select save_push_token($1)", [phone])), "signed out, no phone can be added");
  await as(BUY, "select save_push_token($1)", [phone]);
  await notify(BUY, "Before setup");
  ok((await posts()).length === 0, "nothing is sent before the secrets exist");
  ok(!!(await fails("anon", "select forget_push_tokens(null, $1)", [[phone]])), "no secret set: phones can't be removed from outside");

  await db.exec("insert into vault.decrypted_secrets values ('push_url', 'https://qa.brix4.com/api/push'), ('push_secret', 's3cret')");
  await notify(BUY, "Reply");
  await notify(BUY2, "No phone");
  let sent = await posts();
  ok(sent.length === 1 && sent[0].body.messages.length === 1 && sent[0].body.messages[0].token === phone && sent[0].body.messages[0].title === "Reply", "sent only to the person's own phone", JSON.stringify(sent));
  ok(sent[0]?.headers.Authorization === "Bearer s3cret" && sent[0].url.endsWith("/api/push"), "sent to the website with the secret");

  await as(BUY2, "select save_push_token($1)", [phone]);
  await db.exec("delete from net.posts");
  await notify(BUY, "Old user");
  ok((await posts()).length === 0, "after someone else signs in on the phone, the first person's stop");
  await as(BUY, "select remove_push_token($1)", [phone]);
  ok((await db.query("select 1 from push_tokens where token = $1", [phone])).rows.length === 1, "nobody can remove another person's phone");

  await as(BUY2, "select save_push_token($1)", [other]);
  ok(!!(await fails("anon", "select forget_push_tokens('wrong', $1)", [[other]])), "a wrong secret can't remove phones");
  await as("anon", "select forget_push_tokens('s3cret', $1)", [[other]]);
  ok((await db.query("select 1 from push_tokens where token = $1", [other])).rows.length === 0, "the website removes phones without the app");

  // New homes for a saved search, next to the email.
  await db.query("update buyer_searches set last_alerted_at = now() - interval '3 days' where user_id = $1 and query = '?pg'", [BUY2]);
  await db.exec("delete from net.posts; delete from notifications where kind = 'new_homes'; delete from email_outbox where kind = 'search_alert'");
  await db.query("select public.queue_search_alerts()");
  const home = (await db.query("select title, link from notifications where user_id = $1 and kind = 'new_homes'", [BUY2])).rows;
  sent = await posts();
  ok(home.length === 1 && home[0].title === "1 new home: PG for men" && home[0].link === "https://brix4.com/explore?pg", "a saved search match becomes a notification", JSON.stringify(home));
  ok(sent.some((p) => p.body.messages.some((m) => m.token === phone && m.link === "https://brix4.com/explore?pg")), "and goes to the phone");
  ok((await one("select count(*)::int as n from email_outbox where kind = 'search_alert' and to_email = 'buyer2@example.com'")).n === 1, "the email is still sent");

  // A real enquiry, and a failing sender must not lose it.
  await as(A, "select save_push_token($1)", ["agent-".padEnd(40, "c")]);
  await db.exec("delete from net.posts");
  await db.query("insert into notifications (user_id, kind, title, body) values ($1, 'lead_assigned', 'Lead assigned to you: Asha', '9999999999')", [A]);
  sent = await posts();
  ok(sent.length === 1 && !JSON.stringify(sent[0].body).includes("9999999999"), "a lead's number stays out of the notification");
  await db.exec("alter table net.posts add constraint broken check (url is null) not valid");
  await notify(A, "Kept");
  ok((await one("select count(*)::int as n from notifications where title = 'Kept'")).n === 1, "if sending breaks, the notification itself is kept");
}

// Still available? Hidden after two questions without an answer; the date a home is free from.
{
  const F = "00000000-0000-4000-8000-00000000f001";
  const G = "00000000-0000-4000-8000-00000000f002";
  await db.query("update organizations set subscription_status = 'active' where id = $1", [orgA]);
  await db.exec("update properties set is_public = false where is_public; delete from email_outbox; delete from notifications");
  const add = (id, title) => db.query("insert into properties (id, org_id, title, property_type, listing_kind, city, price, status, is_public, created_by) values ($1, $2, $3, 'apartment', 'rent', 'Pune', 30000, 'available', true, $4)", [id, orgA, title, A]);
  await add(F, "Fresh <flat>");
  await add(G, "Free flat");
  const get = (id) => one("select *, confirmed_at > now() - interval '1 minute' as fresh from properties where id = $1", [id]);
  const run = async () => (await one("select public.queue_listing_checks() as n")).n;
  const later = (days) => db.query("update properties set confirmed_at = confirmed_at - make_interval(days => $1), freshness_asked_at = freshness_asked_at - make_interval(days => $1) where id in ($2, $3)", [days, F, G]);
  const mails = async () => (await db.query("select * from email_outbox where kind = 'listing_check'")).rows;

  ok((await run()) === 0, "a new listing isn't asked about");
  await later(16);
  await run();
  let f = await get(F);
  let m = await mails();
  ok(f.freshness_asks === 1 && f.is_public, "asked after 15 days, still on the site");
  ok(new Set(m.map((x) => x.to_email)).size === m.length && m.length > 0 && m[0].subject === "Are your 2 listings still available?", "one email per person for all listings", JSON.stringify(m.map((x) => [x.to_email, x.subject])));
  ok(m[0].html.includes("Fresh &lt;flat&gt;") && m[0].html.includes(`https://agent.brix4.com/dashboard/properties/${F}`), "with a safe title and a link to each");
  ok((await db.query("select 1 from notifications where kind = 'listing_check' and user_id = $1", [A])).rows.length === 1, "and one notification");
  ok((await run()) === 0, "not asked again the same day");

  await as(A, "update properties set is_public = true where id = $1", [G]);
  let g = await get(G);
  ok(g.fresh && g.freshness_asks === 0, "Still available resets the clock");
  await as(A, "update properties set confirmed_at = now() + interval '9 years' where id = $1", [G]);
  ok((await one("select confirmed_at < now() + interval '1 day' as t from properties where id = $1", [G])).t, "nobody can switch the question off");

  await later(6);
  await run();
  ok((await get(F)).freshness_asks === 2 && (await get(F)).is_public, "asked a second time after 5 days");
  await later(6);
  await run();
  f = await get(F);
  ok(!f.is_public && !!f.stale_hidden_at && f.status === "available", "hidden after two questions without an answer");
  ok((await mails()).some((x) => x.subject === "We took a listing off Brix4"), "and the owner is told");
  ok((await as("anon", "select 1 from portal_search(p_ids => array[$1]::uuid[])", [F])).rows.length === 0, "gone from search");
  await as(A, "update properties set is_public = true where id = $1", [F]);
  f = await get(F);
  ok(f.is_public && !f.stale_hidden_at && f.freshness_asks === 0, "Show again brings it back");

  // Rented, free again in two months.
  await as(A, "update properties set status = 'rented', available_from = current_date + 50 where id = $1", [G]);
  ok((await as("anon", "select 1 from portal_search(p_ids => array[$1]::uuid[])", [G])).rows.length === 0, "a rented home leaves the site");
  await db.exec("delete from email_outbox");
  await run();
  m = await mails();
  ok(m.length > 0 && m[0].subject === "Your rented property is free again soon", "asked before it is free again", JSON.stringify(m.map((x) => x.subject)));
  await later(30);
  await db.exec("update properties set confirmed_at = now() where id = '" + F + "'");
  ok((await run()) === 0 && (await get(G)).status === "rented", "asked only once, and never shown by itself");

  await as(A, "update properties set status = 'available' where id = $1", [G]);
  const ids = async (by) => (await as("anon", `select id, available_from from portal_search(p_available_by => ${by})`)).rows.map((r) => r.id);
  ok(!(await ids("current_date")).includes(G) && (await ids("current_date")).includes(F), "ready now leaves out homes that are free later");
  ok((await ids("current_date + 60")).includes(G), "a later move-in finds them");
  ok(!!(await as("anon", "select available_from from portal_listing($1)", [G])).rows[0].available_from, "the date shows before signing in");
  ok(!!(await fails(A, "select public.queue_listing_checks()")), "people can't run the job");
  await db.query("update buyer_searches set alerts = true, filters = filters || '{\"moveIn\": \"1m\"}'");
  ok(!(await db.query("select public.queue_search_alerts()").then(() => null, (e) => e)), "saved searches with a move-in choice still work");
}

console.log("\nchat from the lead");
{
  const NEWB = "00000000-0000-4000-8000-0000000000c7";
  await db.exec(`insert into auth.users (id, email) values ('${NEWB}', 'newbuyer@example.com')`);
  await as(A, "update properties set status = 'available', is_public = true where id = $1", [P4]);
  await as(NEWB, "select submit_portal_inquiry($1, 'Asha N', '97400 77711', 'Can I see it on Saturday?')", [P4]);
  const lead = (await one("select id from leads where full_name = 'Asha N'")).id;
  const chat = async (uid) => (await as(uid, "select * from lead_chat($1)", [lead])).rows[0];
  ok((await one("select property_id from lead_interactions where lead_id = $1", [lead])).property_id === P4, "an enquiry records its listing");
  ok((await chat(A)).can_message === true && (await chat(A)).conversation_id === null, "an enquiry from a Brix4 account can be messaged");
  ok(!(await chat(C)) && !(await chat(NEWB)), "outsiders and the customer learn nothing about the lead");
  ok(!!(await fails(C, "select message_lead($1, 'hi')", [lead])), "outsiders can't message it");
  ok(!!(await fails("anon", "select message_lead($1, 'hi')", [lead])), "nor can visitors");
  ok(!!(await fails(A, "select * from lead_buyers")), "agents can't read which account it is");
  ok(!!(await fails(A, "select message_lead($1, '  ')", [lead])) && (await as(NEWB, "select * from conversations")).rows.length === 0, "an empty message opens no chat");
  const id = (await as(A, "select message_lead($1, 'Yes, 11 am works.') as c", [lead])).rows[0].c;
  const seen = (await as(NEWB, "select *, last_message_at > buyer_read_at as unread from conversations")).rows;
  ok(seen.length === 1 && seen[0].id === id && seen[0].unread, "the customer gets an unread chat");
  ok((await as(NEWB, "select * from notifications where kind = 'message'")).rows[0]?.link.endsWith(id), "and a notification");
  ok((await as(A, "select message_lead($1, 'See you.') as c", [lead])).rows[0].c === id && (await chat(A)).conversation_id === id, "the next message stays in the same chat");
  ok((await as(NEWB, "select start_chat($1, 'Asha N', '97400 77711', 'Thanks') as c", [P4])).rows[0].c === id, "and so does the customer's own Chat button");

  // Someone else enquiring with the same number doesn't take over the chat.
  await as(BUY2, "select submit_portal_inquiry($1, 'Asha N', '97400 77711', 'me too')", [P4]);
  ok((await one("select buyer_id from lead_buyers where lead_id = $1", [lead])).buyer_id === NEWB, "the first account stays linked");

  const manual = (await as(A, "insert into leads (org_id, full_name, phone) values ($1, 'Walk In', '97400 77712') returning id", [orgA])).rows[0].id;
  ok((await as(A, "select can_message from lead_chat($1)", [manual])).rows[0].can_message === false, "a lead added by hand can't be messaged");
  ok(/no Brix4 account/.test((await fails(A, "select message_lead($1, 'hi')", [manual])) ?? ""), "and says why");
}

console.log("\nBrix4 ads");
{
  const D = "00000000-0000-4000-8000-0000000000d1"; // runs another agency
  const NOTAP = "00000000-0000-4000-8000-0000000000d3";
  const SEEK = "00000000-0000-4000-8000-0000000000d2"; // a home seeker
  await db.exec(`insert into auth.users (id, email) values ('${D}', 'd@example.com'), ('${SEEK}', 'seek@example.com'), ('${NOTAP}', 'notap@example.com')`);
  const orgD = (await as(D, "select ensure_my_agency() as o")).rows[0].o;
  await as(A, "update properties set status = 'available', is_public = true, listing_kind = 'sale' where id = $1", [P4]);
  await db.query("insert into platform_admins (user_id) values ($1)", [C]);
  const create = "select create_ad($1, $2, $3, $4, $5, $6, $7) as id";
  const status = async (id) => (await one("select status from ads where id = $1", [id])).status;
  const shown = async (city, kind = null, type = null, not = null) =>
    (await as("anon", "select ad_id from portal_ads($1, $2, $3, p_exclude => $4, p_limit => 3)", [city, kind, type, not])).rows.map((r) => r.ad_id);

  ok(!!(await fails(D, create, [orgA, "property", P4, "Bengaluru", null, "ad_week", true])), "others can't advertise for an agency");
  ok(/yours/.test((await fails(D, create, [orgD, "property", P4, "Bengaluru", null, "ad_week", true])) ?? ""), "nor use another agency's listing");
  ok(!!(await fails("anon", create, [orgA, "property", P4, "Bengaluru", null, "ad_week", true])), "visitors can't create ads");
  ok(/for agencies/.test((await fails(OWN, create, [orgO, "agency", orgO, "Bengaluru", null, "ad_week", true])) ?? ""), "private owners can't advertise yet");
  ok(/on sale/.test((await fails(A, create, [orgA, "property", P4, "Bengaluru", null, "featured_week", false])) ?? ""), "only ad prices count");

  const free = (await as(A, create, [orgA, "property", P4, "Bengaluru", "rent", "ad_month", true])).rows[0].id;
  const f = await one("select product_code, listing_kind, status from ads where id = $1", [free]);
  ok(f.product_code === "ad_week" && f.listing_kind === "sale" && f.status === "review", "the free ad is one week and follows its listing", JSON.stringify(f));
  ok((await as(C, "select * from notifications where kind = 'ad'")).rows.length === 1, "Brix4 staff are told");
  ok(/already used/.test((await fails(A, create, [orgA, "agency", orgA, "Mysuru", null, "ad_week", true])) ?? ""), "only one free ad");
  ok(/already have/.test((await fails(A, create, [orgA, "property", P4, "bengaluru", null, "ad_week", false])) ?? ""), "the same ad twice is refused");
  ok((await shown("Bengaluru")).length === 0, "nothing shows before approval");
  ok(!!(await fails(A, "select admin_review_ad($1, 'approve')", [free])) && !!(await fails(A, "select * from admin_ads()")), "agencies can't approve their own ad");
  ok(!!(await fails(A, "select * from ads")) && !!(await fails(A, "select * from ad_taps")) && !!(await fails(A, "select * from ad_rows(null)")), "the tables are closed");
  ok(/Say why/.test((await fails(C, "select admin_review_ad($1, 'reject', ' ')", [free])) ?? ""), "a refusal needs a reason");
  await as(C, "select admin_review_ad($1, 'reject', 'Add a real photo')", [free]);
  ok((await as(A, "select body from notifications where kind = 'ad'")).rows[0]?.body === "Add a real photo", "the agency learns why");

  const ad = (await as(A, create, [orgA, "property", P4, "Bengaluru", null, "ad_week", true])).rows[0].id;
  ok(!!ad, "a refused free ad can be tried again");
  await as(C, "select admin_review_ad($1, 'approve')", [ad]);
  const days = Number((await one("select extract(epoch from ends_at - now()) / 86400 as d from ads where id = $1", [ad])).d);
  ok((await status(ad)) === "running" && days > 6.9 && days <= 7, "approving the free ad starts its 7 days");
  ok((await shown(" bengaluru ")).includes(ad), "it shows in its city");
  ok((await shown("Bengaluru", "sale")).includes(ad) && !(await shown("Bengaluru", "rent")).includes(ad) && !(await shown("Mysuru")).includes(ad), "but not for renters or other cities");
  const type = (await one("select property_type from properties where id = $1", [P4])).property_type;
  ok((await shown("Bengaluru", null, type)).includes(ad) && !(await shown("Bengaluru", null, "warehouse")).includes(ad), "nor for another property type");
  const priced = async (max) => (await as("anon", "select ad_id from portal_ads('Bengaluru', p_max => $1)", [max])).rows.length;
  const price = Number((await one("select price from properties where id = $1", [P4])).price);
  ok((await priced(price)) === 1 && (await priced(price - 1)) === 0, "nor above the searched budget");
  ok(!(await shown("Bengaluru", null, null, P4)).includes(ad), "nor on its own page");
  await as(A, "update properties set status = 'sold' where id = $1", [P4]);
  ok((await shown("Bengaluru")).length === 0, "a sold home's ad disappears at once");
  await as(A, "update properties set status = 'available' where id = $1", [P4]);

  await as("anon", "select ad_seen($1)", [ad]);
  await as(SEEK, "select ad_seen($1)", [ad]);
  await as(A, "select ad_seen($1)", [ad]);
  await as("anon", "select ad_tapped($1)", [ad]);
  await as(SEEK, "select ad_tapped($1, false)", [ad]);
  await as(A, "select ad_tapped($1)", [ad]);
  await as(SEEK, "select submit_portal_inquiry($1, 'Kiran', '97400 88811', 'Price?')", [P4]);
  await as(NOTAP, "select submit_portal_inquiry($1, 'No Tap', '97400 88812', 'Price?')", [P4]);
  const mine = (await as(A, "select * from org_ads($1)", [orgA])).rows.find((r) => r.id === ad);
  ok(Number(mine.views) === 2 && Number(mine.taps) === 1, "views and taps count, the agency's own don't", JSON.stringify([mine.views, mine.taps]));
  ok(Number(mine.leads) === 1, "an enquiry after a tap is the ad's lead, others aren't", String(mine.leads));
  ok(/^From your Brix4 ad/.test((await one("select i.note from lead_interactions i join leads l on l.id = i.lead_id where l.full_name = 'Kiran'")).note), "and the lead says so");
  ok((await as(D, "select * from org_ads($1)", [orgA])).rows.length === 0 && (await as(B, "select * from org_ads($1)", [orgA])).rows.length === 0, "results are for the owner and managers");

  // Paid ad: approved first, then paid.
  const paidAd = (await as(A, create, [orgA, "agency", orgA, "Bengaluru", null, "ad_month", false])).rows[0].id;
  const record = (order, id, amount = 29900, uid = A, org = orgA) =>
    fails(uid, "select record_payment_order($1, $2, 'ad_month', $3, $4, $5)", [order, org, id, amount, orderSig(order, org, "ad_month", id, amount)]);
  ok(/approved/.test((await record("ad_1", paidAd)) ?? ""), "no payment before approval");
  await as(C, "select admin_review_ad($1, 'approve')", [paidAd]);
  ok((await status(paidAd)) === "approved" && !(await shown("Bengaluru")).includes(paidAd), "an approved ad waits for payment");
  ok(!!(await record("ad_1", paidAd, 100)), "the wrong price is refused");
  ok(!!(await record("ad_1", paidAd, 29900, D, orgD)), "another agency can't pay for it");
  ok(!(await record("ad_1", paidAd)), "the payment is recorded");
  ok(!!(await fails(A, "select withdraw_ad($1)", [paidAd])), "an ad with a payment on its way can't be removed");
  await as(A, "select confirm_payment('ad_1', 'pay_ad1', $1)", [sig("ad_1|pay_ad1", KEY)]);
  await as(A, "select confirm_payment('ad_1', 'pay_ad1', $1)", [sig("ad_1|pay_ad1", KEY)]);
  const left = async (id) => Number((await one("select extract(epoch from ends_at - now()) / 86400 as d from ads where id = $1", [id])).d);
  ok((await left(paidAd)) > 27.9 && (await left(paidAd)) <= 28, "paying starts 28 days, once");
  const turns = new Set();
  for (let i = 0; i < 40; i++) turns.add((await as("anon", "select ad_id from portal_ads('Bengaluru', 'sale')")).rows[0].ad_id);
  ok(turns.size === 2, "ads in the same city take turns");

  await db.query("update ads set ends_at = now() - interval '1 hour' where id = $1", [paidAd]);
  ok(!(await shown("Bengaluru")).includes(paidAd), "an ad ends by itself");
  ok((await one("select queue_ad_reports() as n")).n === 1 && (await one("select queue_ad_reports() as n")).n === 0, "the agency gets its results once");
  await record("ad_2", paidAd);
  await as(A, "select confirm_payment('ad_2', 'pay_ad2', $1)", [sig("ad_2|pay_ad2", KEY)]);
  ok((await shown("Bengaluru")).includes(paidAd), "paying again runs it again");
  await as(C, "select admin_review_ad($1, 'stop', 'Wrong phone number')", [paidAd]);
  const admin = (await as(C, "select * from admin_ads()")).rows.find((r) => r.id === paidAd);
  ok(!(await shown("Bengaluru")).includes(paidAd) && admin.status === "stopped" && Number(admin.paid_paise) === 59800, "staff can stop an ad and see what was paid");
  ok(!!(await record("ad_3", paidAd)), "a stopped ad can't be paid for");
  await as(A, "select withdraw_ad($1)", [free]);
  ok(!!(await fails(A, "select withdraw_ad($1)", [ad])), "only ads that never ran can be removed");
  await db.query("delete from platform_admins where user_id = $1", [C]);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
