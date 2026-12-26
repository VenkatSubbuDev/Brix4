# Brix4 ads

Agencies and builders pay to show a listing, a project or their agency to people searching a city on Brix4 (website and app).

- **Prices:** first ad free (1 week, one per agency), then ₹99 for 1 week or ₹299 for 4 weeks, one city. Edit in Admin, Prices and plans.
- **Steps:** the agency creates it in **Brix4 ads** on agent.brix4.com. Brix4 staff approve or reject it in **Admin, Ads**. A free ad then
  starts by itself; a paid one starts when the agency pays. Nobody pays before approval, so a rejected ad needs no refund.
- **Where it shows:** one card marked Sponsored in search results and on listing pages. It is matched by city, buy or rent, type, BHK and
  budget only. Ads in the same city take turns. If the home is sold or hidden, the ad stops showing.
- **Results:** views, taps and leads. An enquiry within 7 days of a tap counts, and the lead's note starts with "From your Brix4 ad".
- **If staff stop a paid ad**, refund it in the Razorpay dashboard if money is due.
- **Payments** are on the website only. The app shows ads and doesn't sell them.

Database: `supabase/migrations/20270101000000_brix4_ads.sql`. Not built: offer notifications to buyers (needs a separate opt-in).

Before the first ad runs on production: apply the migration, set the Razorpay keys (`docs/phase3-setup.md`), and answer **Yes** to
"Contains ads" in Play Console, App content.
