# Brix4 — project context for Claude Code

Brix4 is a real-estate CRM for Indian property brokers / channel partners, built by Venkat.
This file is the handoff from a review session (29 Nov 2026). Read it before making changes.

## Repos on this machine
- `D:\Projects\Brix4Latest` — **current app** (this folder). Next.js 16 (App Router), React 19, Tailwind 4, TypeScript, Supabase (`@supabase/supabase-js`), lucide-react.
- `D:\Projects\Brix4` — older version. Next 14, Prisma (SQLite dev), NextAuth. Has things worth porting back (see "Port from old Brix4").

## What exists today (Brix4Latest)
- Public side: `/` landing, `/explore` search + filters, `/property/[slug]` detail (trust score, RERA, locality price bands). Sample data is Bengaluru.
- Partner side: `/dashboard` with `properties`, `leads`, `campaigns`, `analytics`, `settings`. Shell in `src/components/dashboard/dashboard-shell.tsx`.
- Auth: `/login` (email+password, Google OAuth) and `/register` call Supabase. **These are the only pages that touch Supabase.**
- **Every dashboard page reads from `src/lib/mock-data.ts`.** It is a prototype, not a working CRM yet.
- Schema: `supabase/migrations/` — `20260504000000_initial_schema.sql` (v1, partner-scoped) then `20261129000000_schema_v2.sql` (org-scoped, see "Schema v2 notes"). RLS tests: `npm run test:db` (PGlite, no DB needed) — extend `supabase/tests/rls.test.mjs` whenever policies change.
- Supabase clients: `src/lib/supabase/client.ts` (browser), `src/lib/supabase/server.ts` (`supabaseServer` anon + `supabaseAdmin` service role — never import admin into client code).

## Progress
- Step 1 (copy & visual cleanup) done 29 Nov 2026. Dashboard home is the "Today" follow-ups view (still mock data). Leads/properties/campaigns are tables.
- Step 2 (schema v2) done 29 Nov 2026. Migration written and tested in PGlite; **not yet applied to the real Supabase project.**
- Step 3 (leads module) built 29 Nov 2026, **not yet run against a real Supabase project** (no .env.local on this machine). Cookie auth via `@supabase/ssr` + `src/proxy.ts`; Today view, leads table/filters, add/edit lead, timeline, log call + next follow-up, stage change with lost reason, CSV import with phone dedupe. Migration `20261129010000_leads_module.sql` (plain unique constraint for import upsert, status-change trigger). Tests: `npm test` (unit), `npm run test:db` (RLS). Not done: bulk actions, kanban, filters by budget/locality.

- 5 Dec 2026: git repo at https://github.com/VenkatSubbuDev/Brix4 (branch `main`). CI in `.github/workflows/ci.yml` (web lint/types/tests/RLS/build; mobile types/tests/bundle; APK on main). Android app in `mobile/` (Expo SDK 58): Today, leads list/search, lead page with log call + follow-up + stage, add lead, sign in/up. Not run against a real Supabase project yet. It imports `src/lib/format.ts` and `src/lib/leads/constants.ts` from the web, so keep those import-free. The root `tsconfig.json` and ESLint ignore `mobile/`.

- 5 Dec 2026 (later): Real Supabase project connected (ref ztpbfdbozmlszbjbwdbc); all migrations through `20261205010000_inquiry_follow_up.sql` applied. Built: properties module (`src/lib/properties/`), agent sites via host rewrite in `src/proxy.ts` → `/b/[slug]` (public pages moved into `src/app/(public)/`), `submit_inquiry`/`get_agent_site` RPCs, `message_templates` + saved WhatsApp messages, dashboard counts + phone bottom tabs, Android Home/Listings/call prompt, Playwright in `e2e/` (`npm run e2e:watch`). Plan and competitor notes: `docs/ROADMAP.md`. `src/lib/templates.ts`, `src/lib/properties/constants.ts` and `match.ts` are shared with mobile: keep them import-free.

- 6 Dec 2026: Platform admin at `/dashboard/admin` (overview, agencies with plan/status/paid-until, users with last active + approximate city, listings by category). Admin data only through `admin_*` SECURITY DEFINER functions that check `is_platform_admin()`; no service-role key in the app. Migration `20261206000000_platform_admin.sql` also adds `organizations.subscription_status/plan_ends_at`, `profiles.last_seen_at/last_city/...` (`record_activity` RPC, city from Vercel IP headers), `properties.latitude/longitude`. Suspended agencies see a "paused" page and their site goes offline. GA4 + Clarity on public pages only, after cookie consent (`src/components/analytics.tsx`, env `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_CLARITY_PROJECT_ID`). `/privacy`, `/terms`. Listing photos (web upload, Android camera/gallery) in `property-media/<org>/<property>/`, cover = `hero_image_url`. Android: pick lead from contacts, pin listing location; permissions asked on use with an explanation first; storage, background location, call log and SMS deliberately not requested (Play policy). Mic: since 21 Dec 2026, push-to-talk only (see below).

## Schema v2 notes
- Values are lowercase snake_case text with CHECK constraints (not Postgres enums), so adding a value is a one-line migration.
  - `leads.status`: new, contacted, follow_up, visit_scheduled, negotiation, won, lost (lost requires `lost_reason`).
  - `leads.source`: 99acres, magicbricks, housing, nobroker, facebook, instagram, google, website, walk_in, referral, whatsapp, other.
  - `properties.status`: draft, available, token_received, under_negotiation, sold, rented, withdrawn. `listing_kind`: sale/rent. `market`: resale/new_project.
- `leads.phone_normalized` is a generated column (`public.normalize_in_phone`); unique per org → use it for CSV dedupe (`on conflict (org_id, phone_normalized)` needs the partial-index predicate `where phone_normalized is not null`).
- Insert `lead_interactions` with `next_follow_up_at` to log a call and reschedule in one write; a trigger updates the lead.
- Child tables use composite FKs `(lead_id, org_id)` / `(property_id, org_id)` so rows can't cross orgs.
- Inserts must set `created_by = auth.uid()` (it defaults to that) for leads and interactions — RLS checks it.
- `organizations.plan` is not updatable by users (column grants); change it only with the service role (billing).
- Signup trigger always creates a new org. **Team invites (step 5) need a flow that adds the user to an existing org instead** — e.g. an `invites` table checked in `handle_new_user`.
- Microsite (step 6): `organizations.slug` and `properties.is_public` / `slug` are already there; anon can read only `is_public and status = 'available'` properties.

## Product direction (agreed starting point)
- **CRM-first, not a marketplace.** Competing with 99acres / MagicBricks / Housing / NoBroker as a marketplace needs supply + demand + big marketing spend. A broker CRM can earn from the first paying broker.
- Instead of a marketplace, give each broker a **public microsite** of their own listings they can share on WhatsApp. A marketplace can grow later from aggregated inventory.
- Target: brokers / channel partners in **one city** first. (Open question for Venkat: which city, and which segment — independent resale brokers, builder channel partners, or rental agents.)
- Pricing idea from old version: Basic ₹499 / Pro ₹799 / Enterprise ₹999 per month. Consider a free tier for solo brokers. Validate with real brokers before building billing.

## Why it currently looks AI-generated — fix these
1. **Copy talks about the build, not the business.** Remove/rewrite lines like:
   - "Supabase-ready auth, data model, and storage structure"
   - "Mode toggle with polished light and dark themes"
   - "The customer experience now follows the visual identity in your logo"
   - "Brix4 now spans both sides of the property journey…"
   - "Discovery features inspired by market leaders…"
   - "Included in this build" box on `/login`
2. **Buzzword overuse:** "premium", "polished", "intelligence", "growth engine", "cockpit". Write like a broker talks: "Never miss a follow-up", "Know which lead to call first", "Share listings on WhatsApp in one tap".
3. **Visual tics:** Sparkles pill badge, tiny uppercase tracked eyebrow label above every heading (~45 uses of `tracking-[0.2x]`), radial glow blobs in `layout.tsx`, `rounded-[2rem]` cards everywhere, decorative fake bar chart on landing. Tone these down; use fewer, more purposeful elements.
4. **Fake stats** on landing ("18,420+ live listings", "11 min avg response", "Rs.8.6Cr GMV"). Remove — the product has no users yet; this kills trust.
5. **Dashboard pages all share one layout** (eyebrow + big heading + card grid). A CRM needs dense tables, filters, bulk actions, quick actions per row.
6. Mock names that don't fit the market (e.g. "Eleanor Kade" in Varthur). Use realistic Indian names/data.
7. Replace the default README with a real one.
8. Landing has a duplicate header (root `layout.tsx` header + another header inside `page.tsx`). Keep one.

## Features that make it feel real for Indian brokers (priority order)
1. **Today's follow-ups** as the dashboard home: overdue / today / upcoming, one-tap call (`tel:`) and WhatsApp (`https://wa.me/91XXXXXXXXXX?text=...`), quick note after each call, set next follow-up date.
2. **Lead pipeline**: New → Contacted → Follow-up → Visit scheduled → Negotiation → Won / Lost (with lost reason). Table view with filters (status, source, assignee, budget, locality) + optional kanban.
3. **Single lead inbox**: sources = 99acres, MagicBricks, Housing, Facebook/Instagram lead ads, Google, walk-in, referral, WhatsApp. CSV import first; later parse portal lead emails. **Duplicate detection by phone number** (normalize to +91).
4. **Buyer requirements + matching**: requirement (buy/rent, BHK, budget min/max, localities, property type, possession) ↔ inventory match; generate a shareable shortlist link for WhatsApp.
5. **Site visits**: schedule, reminder, post-visit feedback (liked / not liked / reason).
6. **Inventory the way brokers think**: resale vs new project; project → tower → floor → unit; facing (vastu); furnishing; private owner contact (never public); RERA number; commission %.
7. **Deals & commission**: token amount, agreement date, deal value, commission %, co-broking split, payment received status.
8. **Rentals**: owner + tenant, rent, deposit, agreement start/end, renewal reminders.
9. **Teams**: owner / manager / telecaller / field agent roles, lead assignment, activity log.
10. **Broker microsite**: `/b/[brokerSlug]` public page with their listings + inquiry form that creates a lead.

## Technical gaps to fix
(The first four bullets are addressed by schema v2.)
- **RLS blocks teams.** Every policy is `auth.uid() = partner_id`, so team members can't see the owner's data. Add `organizations` + `organization_members (org_id, user_id, role)` and scope tables by `org_id`; policies check membership.
- **Public storage bucket.** `property-media` is public — fine for photos, but owner documents / agreements need a **private** bucket with signed URLs.
- **Leads table is too thin.** Add: `assigned_to`, `status` as enum/check constraint, `next_follow_up_at`, `lost_reason`, `requirement` fields or a separate `requirements` table, phone normalized + unique per org.
- Add tables: `lead_interactions` (call/whatsapp/visit/note, outcome, created_by), `requirements`, `deals`, `rentals` (later).
- Server-side auth: protect `/dashboard/*` (middleware or server component check). Currently dashboard renders mock data without a session check.
- Move data access to server components / server actions; keep service-role usage server-only.

## Port from old Brix4 (`D:\Projects\Brix4`)
- `prisma/schema.prisma`: `LeadStatus` enum, `Lead.assigneeId`, `LeadInteraction`, `BrokerProfile` (licenseNumber, whatsappNumber, verified), `Role` enum, `SubscriptionTier`.
- `src/app/dashboard/whatsapp/page.tsx` (WhatsApp automation ideas), `src/app/subscriptions/page.tsx` (tier copy), `src/app/admin/page.tsx` (platform admin).
- Translate Prisma models into Supabase SQL; don't bring Prisma/NextAuth back.

## Plan — work in this order
1. **Copy & visual cleanup** (quick win): rewrite landing/login/register/dashboard copy in a broker's voice, remove fake stats and build-talk, reduce visual tics, fix duplicate header, real README.
2. **Schema v2** in `supabase/` as a migration: organizations, members, leads v2, lead_interactions, requirements, deals; RLS by org membership; private documents bucket.
3. **Leads module wired to Supabase**: pipeline table + filters, add/edit lead, interactions timeline, follow-ups view as dashboard home, call/WhatsApp actions, CSV import with phone dedupe.
4. Properties module wired to Supabase (CRUD + media upload), then requirements matching + shortlist link.
5. Visits, deals/commission, teams & assignment.
6. Broker microsite.
7. Billing (Razorpay) only after 5–10 brokers have piloted it.

## Non-code next step for Venkat
Show the app to 5–10 local brokers, offer a free pilot, and note what they actually complain about. Let that reorder the plan.

## Conventions
- Indian formatting: ₹ with lakh/crore (`₹88 L`, `₹2.35 Cr`), phone +91, dates DD MMM YYYY.
- Keep the existing CSS variables / theme tokens in `globals.css`; don't add a new UI library without asking.
- Don't commit `.env`; use `.env.example`.
- 21 Dec 2026: Lead pipeline (`docs/lead-pipeline.md`): `qualified` status, qualification checklist + generated `lead_score` / `is_qualified`, "Ready to share" filter. WhatsApp share templates with lead name + listing, editable, logged with `lead_interactions.property_id`. Profile photos in public bucket `avatars/<uid>/` (own folder only), `profiles.avatar_url`. Migration `20261221000000_pipeline_avatars_shares.sql` (deploy code only after it is applied; session reads `avatar_url`). App More tools are in-app screens (`mobile/src/screens/tools/`). Voice: push-to-talk only (`expo-speech-recognition`, Web Speech on web) for search and lead notes; RECORD_AUDIO requested on first tap after a disclosure; no background listening, no audio stored, never for ads. Rent is listed before Buy everywhere.
- 25 Dec 2026: Android back button in one place, `mobile/src/lib/back.ts` (rules, tested) and `useBack.ts` (hooks): open panel, page, previous tab, then "Press back again to exit". New inline panels need `useBackHandler`; Modals use `onRequestClose`. App Account pages: home seekers get enquiries, visits, messages, saved searches and alerts, recently viewed (phone only), posted properties, EMI, notification settings (`screens/buyer/AccountScreens.tsx`, data in `lib/buyer.ts`); agents get My performance and notification settings (`screens/AccountPages.tsx`). The phone's shortlist syncs with `buyer_shortlist` after sign-in. `emi()` moved to `src/lib/format.ts`, shared with mobile. No migration. The website still has no switch for `email_new_enquiries`.
