# QA and production

Brix4 runs twice, on two free Supabase projects. Test everything on QA first, then ship to production.

| | QA (test) | Production |
|---|---|---|
| Git branch | `qa` | `main` |
| Supabase project | `brix4-qa` (ref `jfsroomqogsabtjtcgdm`, Tokyo) | `Brix4` (ref `ztpbfdbozmlszbjbwdbc`, Tokyo) |
| Website | qa.brix4.com, agent.qa.brix4.com, `<agency>.qa.brix4.com` | brix4.com, agent.brix4.com, `<agency>.brix4.com` |
| Android build (CI artifact) | `brix4-android-qa-<sha>` / `brix4-play-bundle-qa-<sha>` | `brix4-android-prod-<sha>` / `brix4-play-bundle-prod-<sha>` |
| Shows a "TEST" banner | yes | no |
| In Google search | never (robots + noindex) | yes |

## Everyday flow

1. Work lands on `qa` first (`git push origin <branch>:qa`). CI builds the QA app and Vercel deploys qa.brix4.com.
2. New SQL migrations are applied to **QA first**, checked there, then applied to prod with the owner's OK.
3. When QA looks right, merge `qa` into `main`. CI builds the prod app; Vercel deploys brix4.com.

## Play Store

- The **closed test** (12+ testers for 14 days) uses the **QA** bundle: testers see the TEST banner and can't touch real data.
- For the **public launch**, upload a fresh **prod** bundle from `main` (it always has a higher version code).
- The final "Start rollout" / "Publish" button is pressed by the owner, never by an assistant.

## Where the settings live

- **Website (Vercel):** environment variables for **Preview → branch `qa`**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  (QA publishable key), `NEXT_PUBLIC_ROOT_DOMAIN=qa.brix4.com`, `NEXT_PUBLIC_APP_ENV=qa`. Production keeps its own values.
  Domains `qa.brix4.com`, `agent.qa.brix4.com` and `*.qa.brix4.com` are assigned to the `qa` git branch.
- **Android (CI):** `.github/workflows/ci.yml` picks the QA URL and publishable key on the `qa` branch (they are public by
  design, like prod's) and the `EXPO_PUBLIC_*` repository secrets on `main`.
- **Supabase QA auth:** Site URL `https://qa.brix4.com`; redirect URLs `https://qa.brix4.com/**`, `https://agent.qa.brix4.com/**`,
  `brix4://**`, `http://localhost:3000/**`.

## Still to do by the owner (secrets and sign-ins)

- **Google sign-in on QA:** in Google Cloud → APIs & Services → Credentials → the Brix4 OAuth client, add the redirect URI
  `https://jfsroomqogsabtjtcgdm.supabase.co/auth/v1/callback`; then in Supabase brix4-qa → Authentication → Sign In / Providers →
  Google, paste the same client ID and secret as prod.
- **Email, Razorpay, WhatsApp on QA** are optional: without their Vault secrets, emails just queue and payments stay off.

## Free-plan notes

- Supabase free allows 2 active projects per account; both are used (prod + QA).
- A free project **pauses after 7 days without activity**. If qa.brix4.com stops working, open the brix4-qa project in
  Supabase and click **Restore**.
