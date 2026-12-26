# Brix4 on Google Play — listing, forms and release steps

Developer account: personal, "Brix4" (created 8 Dec 2026). App package: `com.brix4.app`.

## 1. One-time: upload key → GitHub

The upload key was created on the owner's PC in `C:\Users\<you>\Documents\Brix4-play-signing\` (never commit it; back the folder up to Google Drive).
`README-secrets.txt` there lists the three GitHub secrets to add yourself under **GitHub → Brix4 repo → Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
|---|---|
| `ANDROID_UPLOAD_KEYSTORE_BASE64` | the whole contents of `brix4-upload.p12.base64.txt` |
| `ANDROID_UPLOAD_KEY_ALIAS` | `upload` |
| `ANDROID_UPLOAD_PASSWORD` | the password in `README-secrets.txt` |

After that, every push to `main` builds **two** files in Actions → CI → Artifacts:
- `brix4-android-…` — APK for sideloading/testing (signed with a test key).
- `brix4-play-bundle-…` — **AAB for Google Play** (signed with the upload key). Its version code is the CI run number, so every upload is higher than the last.

Use **Play App Signing** (the default) when you create the app: Google keeps the real signing key; ours is only the upload key and can be reset by Google if lost.

> Phones that installed the test APK must uninstall it before installing from the Play Store (different signature).

## 2. Create the app (after identity verification)

Play Console → **Create app**
- App name: **Brix4 — Property & Broker CRM** (max 30 chars; "Brix4" alone also fine)
- Default language: English (India) – en-IN
- App or game: **App** · Free or paid: **Free**
- Declarations: tick Developer Program Policies and US export laws.

## 3. Store listing

**Short description (≤ 80):**
> Find homes direct from owners & agents. Free CRM for property brokers in India.

**Full description (≤ 4000):**
> Brix4 is two apps in one: a property search for home seekers, and a free CRM for real estate agents and brokers in India.
>
> FOR HOME SEEKERS
> • Search flats, houses, plots and offices to buy or rent
> • Filter by city, locality and BHK, or tap "Near me"
> • Call or WhatsApp the owner or agent directly — no middlemen, no spam
> • Save homes you like and share them with family
> • Ask for a call back in one tap
>
> FOR OWNERS
> • Post your property free on brix4.com — no brokerage
>
> FOR AGENTS AND BROKERS (free during our pilot)
> • Today's calls: overdue, due today and new leads in one place, so you never miss a follow-up
> • Add a lead from your contacts in seconds, log every call
> • Your listings with photos and location, shared to WhatsApp in one tap
> • Match leads to listings automatically
> • Your own agency website (yourname.brix4.com) and free listings on brix4.com
> • Team roles for owners, managers, telecallers and field agents
>
> Brix4 asks for your contacts, camera or location only when you use the feature that needs it, and never tracks you in the background.
>
> Questions or feedback: support@brix4.com

**Graphics** (in `docs/play-store/`):
- App icon 512×512: `icon-512.png`
- Feature graphic 1024×500: `feature-graphic-1024x500.png`
- Phone screenshots (2–8, 1080×1920): `screen-1-welcome.png`, `screen-5-agent-login.png`. **Add 3–4 more from your phone** once real listings with photos are live: Home dashboard, Follow-ups, a listing page, home search. (The live portal today only has a "Sample" listing and a test listing, which would look bad in the store.)

**Category:** House & Home · **Tags:** Real estate, Productivity
**Contact:** email support@brix4.com, website https://brix4.com
**Privacy policy:** https://brix4.com/privacy

## 4. App content forms (Policy → App content)

| Form | Answer |
|---|---|
| Privacy policy | https://brix4.com/privacy |
| App access | **Some functionality is restricted.** Agent CRM needs a login. Give Google a demo agent account (create one, e.g. `playreview@…`, with a few sample leads and listings) + the steps: "Open app → I'm an agent or broker → Log in". **Opening a property as a home seeker needs a login too:** give a second demo account + the steps: "Open app → Rent or buy a home → open any property → Sign in to continue → email and password". Never use your own account. |
| Ads | **No** up to version 77. **Yes** from the first version with Brix4 ads: agents' own Sponsored cards in the home search, no ad network. Change it before the first ad runs |
| Content rating | Questionnaire category **"All other app types"**. No violence, sex, drugs, gambling, profanity. **Users can interact/communicate** (enquiries, WhatsApp): Yes. **Shares user location with others**: No. Expected rating: Everyone / 3+ (or "Rated for 3+"). |
| Target audience | **18 and over** only. Not designed for children. |
| News app | No |
| COVID-19, government, financial features, health | No / None |
| Data safety | See section 5 |
| Account deletion | URL: **https://brix4.com/privacy#delete-account** (in-app: Account → Delete my account) |

## 5. Data safety answers

- Does the app collect or share user data? **Yes, collects. Does not share** with third parties (Supabase, Vercel and Google are service providers, which Google doesn't count as sharing).
- Encrypted in transit: **Yes** (HTTPS). Users can request deletion: **Yes**.

| Data type | Collected | Why | Optional? |
|---|---|---|---|
| Name | Yes | Account management, App functionality | Required for agents |
| Email address | Yes | Account management | Required |
| Phone number | Yes | App functionality (profile, enquiries) | Optional |
| Precise location | Yes | App functionality (pin a listing when "Save location" is tapped) | Optional |
| Contacts | Yes | App functionality (only the one contact picked as a lead) | Optional |
| Photos | Yes | App functionality (listing photos the user picks) | Optional |
| Other in-app messages | Yes | App functionality (enquiries, buyer–agent chat) | Optional |
| Other user-generated content | Yes | App functionality (leads, notes, listings) | Required for agents |
| Device or other IDs | Yes, once notifications are in the build | App functionality (the phone's notification address, only while notifications are on) | Optional |
| App interactions | Yes | Analytics (last active, platform) | Required (automatic) |

Not collected: financial info (payments happen on the website via Razorpay), health, files, calendar, call logs, SMS, contacts list, web history, device IDs for ads.

> "Near me" in home search turns the phone's location into a city name **on the phone** and doesn't send the location to Brix4, so it isn't "collected" — but declaring precise location for "Save location" covers it either way.

## 6. Closed test (needed before production)

1. Testing → **Closed testing** → Create track ("Pilot").
2. Countries: **India**.
3. Testers: an email list of **at least 12** Gmail addresses (family, friends, pilot agents). They must opt in via the link and **keep the app installed for 14 days in a row**.
4. Create release → upload the latest `brix4-play-bundle-….aab` → release notes: "Pilot build: home search, agent CRM, follow-ups." → Review → **Start rollout to Closed testing**.
5. After 14 days with 12+ testers: Dashboard → **Apply for production** (answer the questions about testing honestly). Google replies in about a week.

Every later release: push to `main`, download the new AAB, upload it to the track.
