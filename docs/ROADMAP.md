# Brix4 — what's built and what's next

Updated 6 Dec 2026.

## Where Brix4 stands against the portals

99acres, MagicBricks, Housing.com and NoBroker are **marketplaces**: they sell a broker visibility and leads, then the
broker is on their own. Brix4 should not try to be another portal. It is the place a broker works *after* the lead
arrives: call, WhatsApp, follow up, show matching flats, close. Every portal lead (and every walk-in, referral and
Facebook lead) lands in one list.

What a broker gets from Brix4 that the portals don't give:

| Need | Portals | Brix4 |
| --- | --- | --- |
| One list of leads from every source, no duplicates | Each portal has its own inbox | ✅ One list, deduped by phone, CSV import |
| Never forget a follow-up | ✕ | ✅ Calls due today, overdue, next 7 days |
| Log a call in two taps | ✕ | ✅ Web and Android, plus a "how did it go?" prompt after each call on Android |
| Send the right WhatsApp message fast | ✕ | ✅ Saved messages filled with the buyer's name, logged on the timeline |
| Match buyers to my own inventory | Only to their listings | ✅ Matching buyers per listing, matching listings per lead |
| My own website with my listings | Paid microsites | ✅ `ravi.brix4.com`, enquiries become leads |
| Team: who called whom | Limited | ✅ Roles, assignment, "Mine" filter (invites still to do) |

## Built and working (tested against the real Supabase project)

**Leads and follow-ups**
- Welcome dashboard with counts: calls due today, open leads, active listings, won this month.
- Today: overdue, due today, new leads not yet called, next 7 days, site visits.
- Leads table: stage tabs, search, source and assignee filters. Add, edit, CSV import with duplicate check.
- Lead page: timeline, log call/WhatsApp/visit/note with outcome and next follow-up, stage changes with lost reason, buyer requirement.

**Listings**
- Add/edit/delete listings: sale or rent, type, BHK, area, project/tower/floor/unit, facing, furnishing, possession, RERA.
- Private owner details and commission, visible only to the team.
- Share a listing on WhatsApp; matching buyers on each listing; matching listings on each lead.

**Agent sites**
- Each agency picks an address in Settings → `venixweb.brix4.com` (locally `venixweb.localhost:3000`).
- Public page with available listings, Call and WhatsApp buttons, and an enquiry form.
- An enquiry creates a lead (source "Website"), due for a call right away. A repeat enquiry adds a note instead of a duplicate.

**WhatsApp and calls (no paid API needed)**
- Saved WhatsApp messages per agency (five starters: first contact, missed call, share listings, visit reminder, after visit).
  Placeholders `{name} {agent} {agency} {property} {site}`. Opens WhatsApp with the text filled in; the send is logged.
- Android: tap Call → phone dials → back in Brix4 it asks "How did the call go?" and sets the next follow-up.

**Android app** (`mobile/`): Home with counts, Leads, Listings, lead and listing pages, add lead, saved messages, call prompt.

**Quality**: 17 unit tests, 86 database security tests, Playwright browser tests (watchable), CI on every push, APK build on `main`.

## Next, in order

Ship the first four before charging anyone. Then let the pilot brokers reorder the rest.

1. ~~**Go live on brix4.com**~~ Done 5 Dec 2026: Vercel project `brix4`, domains `brix4.com`, `www` (redirects), `*.brix4.com`, nameservers on Vercel DNS.
2. ~~**Photos on listings**~~ Built 6 Dec 2026: upload on web and from the Android camera/gallery, cover photo on the agent site and in shares, map pin from the phone.
3. **Team invites** (2 days). Owner invites by phone/email, picks role; assignment of new website leads round-robin.
4. **Site visits** (2 days). Schedule from a lead, reminder on the day, feedback after (liked / not liked / why).
5. **Portal lead capture** (3–5 days). Forward 99acres / MagicBricks / Housing lead emails to a Brix4 address → parsed into leads automatically.
6. **Facebook / Instagram lead ads** (3 days). Meta Lead Ads webhook → lead with source and campaign. This is "run ad campaigns" done
   the realistic way: brokers create ads in Meta Ads Manager, Brix4 receives every lead instantly and shows cost per lead and closed deals per campaign.
   Creating ads from inside Brix4 needs Meta Marketing API app review; leave it until brokers ask.
7. **Automatic WhatsApp** (1 week + Meta approval). WhatsApp Business Cloud API (direct from Meta, or via Interakt / AiSensy / Gupshup).
   Needs: Facebook Business verification, a dedicated number, approved message templates. Then: instant reply to every new
   website/portal lead, visit reminders, and a shared WhatsApp inbox. Costs about ₹0.12–0.80 per conversation, charged by Meta.
8. **Cloud calling** (1 week). Exotel or Knowlarity: click-to-call from the web (agent's phone rings first, then the buyer's),
   virtual number on the agent site, call recording and missed-call alerts, calls logged automatically. About ₹1–2 per minute plus a monthly number fee.
9. ~~**Deals and commission**~~ Built 7 Dec 2026 (Phase 4): token, agreement and registration dates, deal value, commission %, co-broking split, payment received, financial-year totals.
10. ~~**Rentals**~~ Built 7 Dec 2026 (Phase 4): tenant, landlord, rent, deposit, agreement dates, one-click renewal, reminders 30 and 7 days before the end (in-app and email). Also in Phase 4: site-visit booking and buyer–agent chat on brix4.com, in-app notifications.
11. **Billing** (after 5–10 brokers have used it for a month). Razorpay Subscriptions: Free (1 user, 50 leads), Pro (per user per month).
    Limits enforced in the database. GST invoice from Razorpay.
12. **Custom domains** for agencies that want `raviproperties.in` instead of `ravi.brix4.com` (Vercel domains API).

**Platform admin** (built 6 Dec 2026): `/dashboard/admin` for Brix4 staff. Agencies with plan, status (trial, active, payment due,
suspended, cancelled) and paid-until date, set by hand until Razorpay; users with last active, app and approximate city; listings by category.

## Needs you (not code)

- **Apply `supabase/migrations/20261206000000_platform_admin.sql`** in the Supabase SQL editor, then make yourself admin:
  `insert into public.platform_admins (user_id) select id from auth.users where email = '<your email>';`
- **Analytics (optional)**: create a GA4 property and a Clarity project, add `NEXT_PUBLIC_GA_MEASUREMENT_ID` and
  `NEXT_PUBLIC_CLARITY_PROJECT_ID` in Vercel → Settings → Environment Variables, redeploy.
- **support@brix4.com**: the privacy and terms pages use it. Set up the mailbox or forwarding (Vercel DNS → MX records), or change `src/lib/legal.ts`.

- **Google sign-in**: create an OAuth client in Google Cloud Console, paste the Client ID and Secret into Supabase → Authentication → Providers → Google.
- **GitHub secrets** (repo Settings → Secrets → Actions): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` for the APK;
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` for the browser tests.
- **A test account** for the signed-in browser tests: put `E2E_EMAIL` / `E2E_PASSWORD` in `.env.local`.
- **Pilot**: show it to 5–10 brokers, write down what they complain about.
