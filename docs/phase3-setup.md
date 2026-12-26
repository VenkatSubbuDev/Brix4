# Phase 3 setup: payments, featured listings, owner listings, WhatsApp

Owner listings work as soon as the migration is applied. Payments and WhatsApp stay off until the keys below are added.
Never paste these keys into chat, code or GitHub. Add them yourself in Vercel and in the Supabase SQL editor.

## 1. Razorpay (test mode first)

1. Razorpay Dashboard, switch to **Test mode**, then Account & Settings, API Keys, **Generate Test Key**. You get a Key ID (`rzp_test_…`) and a Key Secret.
2. Vercel, project `brix4`, Settings, Environment Variables (Production and Preview):
   - `RAZORPAY_KEY_ID` = the Key ID
   - `RAZORPAY_KEY_SECRET` = the Key Secret
3. Supabase SQL editor (the database checks every payment with the same secret):
   ```sql
   select vault.create_secret('PASTE_KEY_SECRET', 'razorpay_key_secret');
   ```
4. Razorpay Dashboard, Webhooks, **Add new webhook**:
   - URL: `https://agent.brix4.com/api/razorpay/webhook`
   - Secret: make up a long random string
   - Events: `payment.captured` and `order.paid`
   Then in the Supabase SQL editor:
   ```sql
   select vault.create_secret('PASTE_WEBHOOK_SECRET', 'razorpay_webhook_secret');
   ```
5. Redeploy on Vercel (Deployments, Redeploy) so the new variables load.
6. Test: sign in at agent.brix4.com as an agency owner, open **Plan & billing**, pay with a Razorpay test card or test UPI ID `success@razorpay`. The plan should show as Active.

**Going live:** after Razorpay approves your KYC, generate Live keys and replace all three values (Vercel `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, Vault `razorpay_key_secret`) and add the webhook again in Live mode with its own secret. To replace a Vault secret:
```sql
select vault.update_secret((select id from vault.secrets where name = 'razorpay_key_secret'), 'NEW_SECRET');
```

## 2. Prices and limits

Brix4 admin, **Prices and plans**. Starting values:

| Plan | Price | Live listings on brix4.com | Featured weeks a month |
|---|---|---|---|
| Free (pilot) | ₹0 | 10 | 0 |
| Basic | ₹499/month, ₹4,990/year | 50 | 2 |
| Pro | ₹799/month, ₹7,990/year | 200 | 5 |
| Enterprise | ₹999/month, ₹9,990/year | Unlimited | 15 |

A featured week on its own is ₹199 (₹49 on QA; production changes only with the owner's OK, in Admin, Prices and plans). Private owners get 3 live listings, free. When a paid plan ends, the agency moves to the free plan 3 days later (a daily job); listings already live stay live.

## 3. WhatsApp alerts for new enquiries (optional)

When an enquiry comes in, Brix4 can send a WhatsApp message to the agency's WhatsApp number (Settings, Agency and public site). It's off until these steps are done.

1. Meta Business Suite, WhatsApp Manager: add a phone number for sending (not one already on the WhatsApp app).
2. Create a message template:
   - Name: `new_enquiry`, Category: Utility, Language: English
   - Body: `New enquiry on Brix4 from {{1}} ({{2}}): {{3}}. Open Brix4 to call them back.`
3. Create a permanent access token (Business Settings, System users, Generate token with `whatsapp_business_messaging`).
4. Supabase SQL editor:
   ```sql
   select vault.create_secret('PASTE_TOKEN', 'whatsapp_token');
   select vault.create_secret('PASTE_PHONE_NUMBER_ID', 'whatsapp_phone_number_id');
   ```
Messages are queued in `whatsapp_outbox` and sent every 5 minutes. Meta charges per conversation.
