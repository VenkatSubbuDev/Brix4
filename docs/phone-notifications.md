# Phone notifications setup (Firebase)

The code is in place but stays off until every step here is done. The app asks nothing and hides its notification switch until then.
Never paste these keys into chat, code or GitHub files. Add them yourself in the places named below.

What people get: agents hear about new enquiries, site visits, messages, leads given to them and rentals ending. Home
seekers hear about replies and new homes for their saved searches. Android asks each person once, right after they sign in;
they can change it any time in Account, Notification settings.

## 1. Firebase project

1. Open https://console.firebase.google.com, **Create a project**, name it `Brix4`. Google Analytics isn't needed.
2. In the project, **Add app**, Android. Package name: `com.brix4.app`. Leave the SHA-1 field empty. **Register app**.
3. **Download google-services.json**. Skip the "Add Firebase SDK" steps; the app already has them.
4. Settings (the gear), Project settings, **Service accounts**, **Generate new private key**. A second JSON file downloads.
   This one is a password: anyone who has it can send notifications as Brix4. Delete it from the computer after step 3 below.

One Firebase project is enough for the test and the live app, because both use the same package name.

## 2. GitHub (so the app build has it)

Repository, Settings, Secrets and variables, Actions, **New repository secret**:
- Name `GOOGLE_SERVICES_JSON`, value: the whole text of `google-services.json`.

## 3. Vercel (so the website can send)

Make up a long random secret first, different for test and live. In PowerShell:

```powershell
-join ((1..48) | ForEach-Object { '{0:x}' -f (Get-Random -Maximum 16) })
```

Project `brix4`, Settings, Environment Variables. Add for Preview (branch `qa`) first, and for Production later:
- `PUSH_SECRET` = that secret
- `FIREBASE_SERVICE_ACCOUNT` = the whole text of the private key file from step 1.4

Then redeploy.

## 4. Supabase (so the database can call the website)

SQL editor of the **QA** project first. The migration `20261229000000_phone_notifications.sql` must already be applied.

```sql
select vault.create_secret('https://qa.brix4.com/api/push', 'push_url');
select vault.create_secret('PASTE_PUSH_SECRET', 'push_secret');
```

For production, later: the same two lines with `https://brix4.com/api/push` and the production secret.

## 5. Build and test

1. GitHub, Actions, CI, **Run workflow** on `qa`. Install the new app on a phone.
2. Sign in as an agent and tap **Allow** when Android asks.
3. From another account, send an enquiry on one of that agent's homes. The phone should show it within a few seconds.
   Tap it: the lead opens. Try it with the app open, in the background, and swiped away.
4. Turn the switch off in Account, Notification settings, and send another enquiry: nothing should arrive.

If nothing arrives, look at the last calls from the database (200 is good, 401 means the two secrets differ, 503 means the
Vercel variables are missing, 502 means Firebase refused the key):

```sql
select status_code, content, error_msg, created from net._http_response order by created desc limit 5;
```

## 6. Before the live app gets it

- Play Console, Data safety: add **Device or other IDs** (see `docs/play-store.md`).
- The privacy page already names Firebase.
