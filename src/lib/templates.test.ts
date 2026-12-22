import assert from "node:assert/strict";
import { test } from "node:test";
import { fillTemplate } from "./templates";

test("fillTemplate fills placeholders and tidies gaps", () => {
  assert.equal(
    fillTemplate("Hi {name}, this is {agent} from {agency}.", { name: "Meena", agent: "Ravi", agency: "Sai Homes" }),
    "Hi Meena, this is Ravi from Sai Homes."
  );
  assert.equal(fillTemplate("Hi {name}, see {site} .", { name: "Meena" }), "Hi Meena, see.");
});

test("share templates fill the lead's search and the listing", async () => {
  const { SHARE_TEMPLATES, describeListing, lookingFor } = await import("./templates");
  const req = { intent: "rent" as const, property_types: ["apartment"], bhk_min: 2, bhk_max: 2, localities: ["Whitefield"] };
  assert.equal(lookingFor(req), "2 BHK flat for rent in Whitefield");
  assert.equal(lookingFor(null), "home");
  assert.equal(lookingFor({ intent: "buy", bhk_min: 3, bhk_max: 4, localities: ["HSR", "Koramangala", "BTM"] }), "3–4 BHK property to buy in HSR or Koramangala");
  const listing = describeListing({ title: "Prestige Lakeside 2 BHK", price: 38000, listing_kind: "rent", locality: "Whitefield" }, (n) => `₹${n}`);
  assert.equal(listing, "Prestige Lakeside 2 BHK, ₹38000/month in Whitefield");
  const body = SHARE_TEMPLATES[0].body;
  assert.equal(
    fillTemplate(body, { name: "Praveen", looking_for: lookingFor(req), listing, link: "https://brix4.com/property/x", agent: "Ravi", agency: "Sai Homes" }),
    "Hello Praveen, looking for the best 2 BHK flat for rent in Whitefield? I have one that fits: Prestige Lakeside 2 BHK, ₹38000/month in Whitefield. Photos and details: https://brix4.com/property/x – Ravi, Sai Homes"
  );
  assert.equal(
    fillTemplate(body, { name: "Praveen", looking_for: "home", listing: "A flat", agent: "Ravi", agency: "Sai Homes" }),
    "Hello Praveen, looking for the best home? I have one that fits: A flat. Photos and details – Ravi, Sai Homes"
  );
});

test("lead score matches the database weights", async () => {
  const { leadScore, isQualified, scoreBand } = await import("./leads/constants");
  const q = { budget_confirmed: true, location_confirmed: true, timeline: "within_3_months" as const, intent_level: null, funds_ready: false };
  assert.equal(leadScore(q), 60);
  assert.equal(isQualified(q), true);
  assert.equal(isQualified({ ...q, location_confirmed: false, intent_level: "high", funds_ready: true }), false);
  assert.equal(leadScore({ budget_confirmed: true, location_confirmed: true, timeline: "immediate", intent_level: "high", funds_ready: true }), 100);
  assert.equal(scoreBand(70).label, "Hot");
  assert.equal(scoreBand(39).label, "Cold");
});
