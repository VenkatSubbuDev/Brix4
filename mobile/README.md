# Brix4 Android app

Expo (React Native) app for brokers and their team on the move. Same Supabase project, tables and row-level
security as the web app, so a telecaller sees only their own leads here too.

What it does today:

- **Today**: overdue, due today, new leads not called yet, next 7 days. Call and WhatsApp on every row.
- **Leads**: search by name / phone / email, filter by stage, scroll through all leads.
- **Lead page**: call, WhatsApp, log a call (outcome + note) and set the next follow-up, change stage (with lost reason), timeline.
- **Add lead**: name, phone (duplicate check by +91 number), source, buy/rent, BHK, budget in lakh, localities.
- **Account**: switch agency, log out. Sign up and log in with email and password.

Not in the app yet: properties, site visits, CSV import, team settings (use the website), a date picker for
custom follow-up times (presets only), push reminders.

## Run it

```bash
cd mobile
npm install
cp .env.example .env    # fill in the same Supabase URL and anon key as the web app
npx expo start          # scan the QR code with Expo Go on an Android phone
```

Checks: `npm run typecheck`, `npm test`.

## Getting an APK

GitHub Actions builds one on every push to `main` (job **Android APK** in `.github/workflows/ci.yml`), or on demand
from Actions → CI → Run workflow. Download it from the run's **Artifacts** and install it on the phone (allow
"install unknown apps").

Before that, add two repository secrets (Settings → Secrets and variables → Actions):

| Secret | Value |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon (public) key. **Never** the service role key |

The CI APK is signed with the default debug key, which is fine for a pilot but not for the Play Store. For the
Play Store, create an upload keystore (or use EAS Build) and build an `.aab`.
