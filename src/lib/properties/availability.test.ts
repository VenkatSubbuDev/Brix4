import assert from "node:assert/strict";
import { test } from "node:test";
import { availabilityState, availabilityUpdate, availableFromLabel, istToday, moveInBy } from "./availability";

const now = new Date("2026-12-25T20:00:00Z"); // 26 December, 1:30 am in India
const base = { status: "available", is_public: true, listing_kind: "rent", available_from: null, confirmed_at: "2026-12-20T00:00:00Z", freshness_asks: 0, stale_hidden_at: null };

test("days are India's, not the server's", () => {
  assert.equal(istToday(now), "2026-12-26");
  assert.equal(moveInBy("now", now), "2026-12-26");
  assert.equal(moveInBy("1m", now), "2027-01-25");
  assert.equal(moveInBy("nonsense", now), null);
});

test("a future date shows, a past one doesn't", () => {
  assert.equal(availableFromLabel("2027-02-25", "2026-12-26"), "Available from 25 Feb 2027");
  assert.equal(availableFromLabel("2026-12-30", "2026-12-26"), "Available from 30 Dec");
  assert.equal(availableFromLabel("2026-12-26", "2026-12-26"), null);
  assert.equal(availableFromLabel("soon", "2026-12-26"), null);
});

test("the owner is offered what fits the listing", () => {
  assert.deepEqual(availabilityState(base, now).choices, ["rented"]);
  assert.deepEqual(availabilityState({ ...base, listing_kind: "sale" }, now).choices, ["sold"]);
  assert.deepEqual(availabilityState({ ...base, confirmed_at: "2026-12-01T00:00:00Z" }, now).choices, ["still", "rented"]);
  const hidden = availabilityState({ ...base, is_public: false, stale_hidden_at: "2026-12-24T00:00:00Z" }, now);
  assert.deepEqual([hidden.label, hidden.ask, hidden.choices], ["Hidden", true, ["show", "rented"]]);
  assert.deepEqual(availabilityState({ ...base, status: "draft" }, now).choices, []);
  assert.equal(availabilityState({ ...base, status: "rented", available_from: "2027-02-25" }, now).note, "Free from 25 Feb 2027");
});

test("sold and rented take it off the site; showing it again brings it back", () => {
  assert.deepEqual(availabilityUpdate("sold"), { status: "sold", available_from: null });
  assert.deepEqual(availabilityUpdate("rented", "2027-02-25"), { status: "rented", available_from: "2027-02-25" });
  assert.deepEqual(availabilityUpdate("rented", "bad"), { status: "rented", available_from: null });
  assert.deepEqual(availabilityUpdate("show"), { status: "available", is_public: true });
});
