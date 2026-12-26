import assert from "node:assert/strict";
import { test } from "node:test";
import { adAudience, adHref, adState } from "./format";

test("an ad's state follows its dates and its listing", () => {
  const now = new Date("2027-01-10T00:00:00Z");
  const ad = { status: "running", ends_at: "2027-01-12T00:00:00Z", live: true } as const;
  assert.equal(adState(ad, now).label, "Running");
  assert.match(adState({ ...ad, live: false }, now).label, /Hidden/);
  assert.equal(adState({ ...ad, ends_at: "2027-01-09T00:00:00Z" }, now).label, "Ended");
  assert.equal(adState({ ...ad, status: "stopped" }, now).ended, true);
  assert.equal(adState({ status: "review", ends_at: null, live: true }, now).ended, false);
});

test("ads link to the right page", () => {
  assert.equal(adHref({ target_kind: "property", target_id: "1", slug: "x" }), "/property/1");
  assert.equal(adHref({ target_kind: "agency", target_id: "1", slug: "gowda" }), "/agency/gowda");
  assert.equal(adAudience({ city: "Pune", listing_kind: "rent" }), "Pune · renters");
});
