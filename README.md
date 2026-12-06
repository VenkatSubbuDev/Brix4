# Brix4

Brix4 is a CRM for property brokers and channel partners in India. It keeps leads, listings, follow-ups and site visits
in one place, and makes it quick to call or WhatsApp a buyer.

> **Status: pilot build.** Sign-up, the Today view and the leads module run on Supabase. Properties, ad campaigns
> and reports still show sample data from `src/lib/mock-data.ts` and say so on the page. See `CLAUDE.md` for the
> product direction and build plan.

## What's here

| Route | What it is |
| --- | --- |
| `/` | Landing page for brokers |
| `/login`, `/register`, `/auth/callback` | Email/password and Google sign-in (Supabase Auth, cookie session) |
| `/dashboard` | Welcome with counts (calls due, open leads, active listings, won this month), then **Today**: overdue, due today, new leads not yet called, next 7 days, and today's site visits. Call, WhatsApp and "log call + next follow-up" on every row |
| `/dashboard/leads` | Lead table with stage tabs, search, source and assignee filters, call / WhatsApp per row |
| `/dashboard/leads/new`, `/dashboard/leads/[id]` | Add a lead; lead page with stage, timeline, log a call, saved WhatsApp messages, matching listings, edit details and requirement |
| `/dashboard/leads/import` | CSV import. Skips phone numbers already in Brix4 or repeated in the file |
| `/dashboard/properties`, `/new`, `/[id]` | Listings: add/edit, sale or rent, private owner details, photos (cover first), map pin, share on WhatsApp, matching buyers |
| `<slug>.brix4.com` (`/b/[slug]`) | The agency's public site: listings, Call/WhatsApp, enquiry form that creates a lead. Locally: `http://<slug>.localhost:3000` |
| `/dashboard/campaigns` | Ad spend and leads per campaign (sample data) |
| `/dashboard/analytics` | Reports (sample data) |
| `/dashboard/settings` | Agency profile and site address, saved WhatsApp messages, plan |
| `/dashboard/admin` | Brix4 staff only (`platform_admins`): every agency with plan, status and paid-until; users with last active and approximate city; all listings by category. 404 for everyone else |
| `/privacy`, `/terms` | Privacy policy and terms (needed for Google sign-in publishing and the Play Store listing) |
| `/explore`, `/property/[slug]` | Public listing search and property detail pages (sample Bengaluru data) |

## Stack

Next.js 16 (App Router, server actions, `src/proxy.ts`), React 19, TypeScript, Tailwind CSS 4, Supabase (`@supabase/supabase-js` + `@supabase/ssr` for cookie sessions), lucide-react.

## Running it locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and fill in your Supabase project values:

   | Variable | Used for |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anon key (browser) |
   | `SUPABASE_SERVICE_ROLE_KEY` | Server only (`src/lib/supabase/admin.ts`). Not used yet; needed later for invites and billing |

3. Create the tables by running the files in `supabase/migrations/` in order, either with `supabase db push`
   (Supabase CLI) or by pasting each file into the Supabase SQL editor, oldest first.
4. In Supabase → Authentication → URL Configuration, set the Site URL and add `http://localhost:3000/auth/callback`
   (and your production `https://…/auth/callback`) to the redirect URLs. Email confirmation links and Google sign-in
   both return there. For Google, also enable the Google provider.
5. Start the dev server:

   ```bash
   npm run dev
   ```

   Then open http://localhost:3000.

Other scripts: `npm run build`, `npm run start`, `npm run lint`, `npm test` (unit tests: CSV import, phone and ₹
formatting, IST dates), and `npm run test:db`, which applies the migrations to an in-memory Postgres (PGlite) and checks
the row-level security rules. Neither test needs a database or Supabase project.

## Android app

`mobile/` is an Expo app for the team on the move: Today follow-ups, leads, log a call, change stage, add a lead.
It talks to the same Supabase project. See [mobile/README.md](mobile/README.md).

## Automated checks (GitHub Actions)

`.github/workflows/ci.yml` runs on every push and pull request:

| Job | Runs |
| --- | --- |
| Web | `npm run lint`, `tsc --noEmit`, `npm test`, `npm run test:db`, `npm run build` |
| Android app | typecheck, unit tests, `expo-doctor`, bundles the app's JavaScript |
| Browser tests | Playwright public-page tests on desktop and phone (needs `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` repository secrets) |
| Android APK | Only on `main` or when run by hand: builds an installable APK and attaches it to the run |

## Watch the app being tested (Playwright)

```
npm run e2e:watch    # opens Chrome and runs every test slowly so you can follow along
npm run e2e:ui       # Playwright's UI: pick a test, step through it, see each screen
npm run e2e          # all tests, desktop and phone, no window
```

Tests live in `e2e/`. `public.spec.ts` needs no account. `broker-flow.spec.ts` signs in, adds a listing and a matching lead, and logs a call;
it runs only when `E2E_EMAIL` and `E2E_PASSWORD` of a separate test account are in `.env.local`. Local runs use your installed Chrome.

See [docs/ROADMAP.md](docs/ROADMAP.md) for what's built and what's next.

## Project layout

```
src/
  app/                  Routes (App Router)
  components/           Site header, theme toggle, dashboard shell, leads/ (forms, buttons)
  lib/session.ts        Signed-in user, their agencies, active agency (brix4-org cookie)
  lib/leads/            Queries, server actions, CSV import, labels
  lib/format.ts         Phone (+91), ₹ lakh/crore, IST date helpers
  lib/supabase/         Browser, server (cookie session) and admin clients
  lib/mock-data.ts      Sample data for pages not yet wired up
  proxy.ts              Refreshes the session; keeps signed-out visitors out of /dashboard
supabase/migrations/     SQL migrations: tables, row-level security, storage buckets
supabase/tests/          RLS tests (npm run test:db)
```

## Data model (schema v2)

Everything belongs to an **organization** (an agency). Signing up creates one automatically, with the new user as owner.

| Table | Holds |
| --- | --- |
| `organizations`, `organization_members` | Agencies and their team. Roles: `owner`, `manager`, `telecaller`, `field_agent` |
| `leads` | Pipeline status, source, assignee, next follow-up. Phone is normalised to +91 and unique per organization |
| `lead_interactions` | Calls, WhatsApp messages, visits and notes. Append-only. Logging one updates the lead's last contact and next follow-up |
| `requirements` | What a buyer or tenant wants: BHK, budget, localities, possession |
| `properties`, `property_private` | Listings. Owner contact and commission sit in `property_private`, which is never public |
| `visits`, `deals`, `campaigns` | Site visits with feedback, deals with token and commission tracking, ad campaigns |

Who sees what: owners and managers see all of the agency's data. Telecallers and field agents see only leads
assigned to or created by them, plus those leads' visits, requirements, interactions and deals.

Storage paths are `<org_id>/...`. `property-media` is public (photos). `documents` is private: serve files from it
with signed URLs.

## Conventions

- Money in ₹ with lakh/crore (`₹88 L`, `₹2.35 Cr`), phone numbers as +91, dates as DD MMM YYYY.
- Theme colours are CSS variables in `src/app/globals.css`. Light and dark mode follow the toggle in the header.
- Never commit `.env` or `.env.local`.
