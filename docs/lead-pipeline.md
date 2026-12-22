# Lead pipeline: research and design (21 Dec 2026)

## What industry real-estate CRMs do

- **Stages are the broker's sales cycle, with an entry rule for each.** Sell.Do (the CRM most Indian developers and channel partners use) tells teams to design the funnel from their own cycle and to write down what moves a lead from one stage to the next ([Sell.Do CRM strategy](https://www.sell.do/blog/how-to-set-up-a-crm-strategy-for-a-real-estate-business), [funnel stages](https://www.sell.do/blog/real-estate-sales-funnel-stages)). The common Indian shape is: enquiry → contacted → qualified → site visit → negotiation → booking (won) / lost, with "nurture" for leads that are real but not ready.
- **Qualification is BANT adapted to property** ([Luxury Presence](https://www.luxurypresence.com/blogs/real-estate-lead-qualification/), [Property Finder](https://www.propertyfinder.ae/partnerhub/lead-generation-vs-lead-qualification-part-1-from-enquiry-to-intent/), [Agent Legend checklist](https://www.agentlegend.com/blog/a-definitive-guide-to-real-estate-lead-qualification-with-a-checklist)): budget (backed by a loan sanction or funds, not just a number), need/location (which localities, how flexible), timeline (0–3 months hot, 3–6 warm, 6+ cold), and intent/authority (are they the decision maker, are they serious or "just looking").
- **Scores are a weighted checklist, not magic.** Points per qualification item, weighted toward timeline and money readiness for buyers. No universal formula exists, so keep it simple and visible, and revisit the weights after real deals.
- **Source tracking** on every lead (portal, ad, walk-in, referral), so cost per lead and per win can be worked out (Brix4 already does this in Campaigns).
- **Activity timeline + follow-up reminder** on every lead: every call, WhatsApp, visit and note logged, and a next follow-up date always set for open leads. LeadSquared and Sell.Do both treat "no lead without a next action" as the core discipline ([LeadSquared real estate](https://www.leadsquared.com/real-estate-crm)).

## What Brix4 already had

Stages `new → contacted → follow_up → visit_scheduled → negotiation → won / lost` (lost needs a reason), 12 sources, `lead_interactions` timeline (call / WhatsApp / visit / note with outcome), next follow-up on every log, site visits, deals, campaigns with cost per lead.

## What changes

1. **New stage `qualified`** between Contacted and Follow-up. Order shown everywhere:
   New → Contacted → Qualified → Follow-up (nurture) → Visit scheduled → Negotiation → Won / Lost.
   It is a one-line CHECK change (values stay text), so old rows and old app builds keep working.
2. **Qualification checklist on the lead** (new columns on `leads`, edited on the lead page in the app and the web):
   | Item | Column | Points |
   |---|---|---|
   | Budget confirmed (they told a range that fits the market) | `budget_confirmed` boolean | 25 |
   | Locality fixed (1–3 localities they will really buy/rent in) | `location_confirmed` boolean | 20 |
   | Timeline | `timeline`: `immediate` (≤ 1 month) 25, `within_3_months` 15, `within_6_months` 5, `later` 0 | up to 25 |
   | Intent | `intent_level`: `high` 20, `medium` 10, `low` 0 | up to 20 |
   | Money ready (loan sanctioned / own funds / deposit ready for rent) | `funds_ready` boolean | 10 |
3. **`lead_score` (0–100)** is a generated column from those items, so the web, the app and SQL always agree and lists can sort by it. Bands: **Hot ≥ 70, Warm 40–69, Cold < 40**.
4. **`is_qualified`** (generated): score ≥ 60 **and** budget and locality confirmed. This is the gate for sharing: the leads lists get a "Qualified" filter, and any later "share lead with another broker / builder" feature must only offer `is_qualified` leads. Ticking the checklist up to qualified on a New/Contacted lead moves it to the Qualified stage (the app/web do this; the DB doesn't force it so brokers can still override).
5. **Activities:** WhatsApp shares are logged as `whatsapp` interactions with a new optional `property_id` (which listing was shared) so the timeline says "Shared 2 BHK in Whitefield". Voice notes are saved as ordinary `note` interactions with the transcribed text; no audio is stored.
6. **Sources:** unchanged list (it already matches Indian portals and ads); the add-lead form keeps asking for it.

## Not done (on purpose)

- No automatic score from behaviour (opens, clicks): Brix4 doesn't track buyers like that, and we don't want to.
- No predictive / AI scoring; weights are visible in this file and in the UI hint, and can be tuned after the pilot.
- Kanban board: the stage filter chips cover it on a phone; a web kanban can come later.
