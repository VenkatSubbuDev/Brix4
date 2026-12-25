/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { backStep, visitTab } from "./back";
import { addRecent, mergeSaved, searchArgs, searchLabel, searchQuery, splitVisits } from "./buyer-logic";
import { contactPhone, emi } from "./shared";

/** Presses back until the app closes, with `gap` ms between presses. */
function pressUntilExit(pages: number, tabs: number, gap: number, max = 10) {
  const steps: string[] = [];
  let warnedAt: number | null = null;
  for (let now = 0; steps.length < max; now += gap) {
    const step = backStep({ pages, tabs, warnedAt, now });
    steps.push(step);
    warnedAt = step === "warn" ? now : null;
    if (step === "page") pages--;
    else if (step === "tab") tabs--;
    else if (step === "exit") break;
  }
  return steps;
}

test("back closes pages, then goes through tabs, then warns, then exits", () => {
  assert.deepEqual(pressUntilExit(2, 3, 500), ["page", "page", "tab", "tab", "warn", "exit"]);
});

test("a slow second press only warns again", () => {
  assert.deepEqual(pressUntilExit(0, 1, 2500, 3), ["warn", "warn", "warn"]);
});

test("tab history: home stays first, no repeats", () => {
  let h = visitTab(["home", "leads", "more"], "leads");
  assert.deepEqual(h, ["home", "more", "leads"]);
  h = visitTab(h, "leads");
  assert.deepEqual(h, ["home", "more", "leads"]);
  assert.deepEqual(visitTab(h, "home"), ["home"]);
});

test("mergeSaved adds the phone's homes the first time only", () => {
  const first = mergeSaved({ local: ["a", "b"], account: ["b", "c"], syncedFor: null, userId: "u1" });
  assert.deepEqual(first, { list: ["a", "b", "c"], upload: ["a"], user: "u1" });
  // Removed on the website: stays removed.
  assert.deepEqual(mergeSaved({ local: ["a", "b"], account: ["b"], syncedFor: "u1", userId: "u1" }).list, ["b"]);
  // Changes made offline or signed out are merged for the same user, never for someone else.
  assert.deepEqual(mergeSaved({ local: ["d"], account: ["b"], syncedFor: "!u1", userId: "u1" }).upload, ["d"]);
  assert.deepEqual(mergeSaved({ local: ["d"], account: ["x"], syncedFor: "!u1", userId: "u2" }), { list: ["x"], upload: [], user: "u2" });
});

test("a saved search uses the website's query and wording", () => {
  const f = { kind: "rent" as const, city: "Pune", q: "Baner", bhk: 2 };
  assert.equal(searchQuery(f), "?kind=rent&city=Pune&q=Baner&bhk=2");
  assert.equal(searchLabel(f), "2 BHK homes for rent in Baner, Pune");
  assert.equal(searchLabel({ kind: "sale", type: "villa", max: 10000000 }), "Villas for sale across India under ₹1 Cr");
});

test("searchArgs passes off switches as null, like the alert job", () => {
  const a = searchArgs({ city: "Pune", verified: false, pets: true, amenities: [] }, 60);
  assert.equal(a.p_verified, null);
  assert.equal(a.p_pets, true);
  assert.equal(a.p_amenities, null);
  assert.equal(a.p_limit, 60);
});

test("recently viewed: newest first, no repeats, at most 20", () => {
  assert.deepEqual(addRecent(["a", "b"], "b"), ["b", "a"]);
  assert.equal(addRecent(Array.from({ length: 20 }, (_, i) => String(i)), "new").length, 20);
});

test("splitVisits sorts coming up and past, and skips plain enquiries", () => {
  const v = (id: string, visit_at: string | null) => ({ id, visit_at });
  const { upcoming, past } = splitVisits(
    [v("late", "2026-12-30T05:00:00Z"), v("soon", "2026-12-26T05:00:00Z"), v("old", "2026-12-01T05:00:00Z"), v("recent", "2026-12-20T05:00:00Z"), v("none", null)],
    new Date("2026-12-25T00:00:00Z")
  );
  assert.deepEqual(upcoming.map((x) => x.id), ["soon", "late"]);
  assert.deepEqual(past.map((x) => x.id), ["recent", "old"]);
});

test("emi", () => {
  assert.equal(Math.round(emi(5000000, 8.5, 20)), 43391);
  assert.equal(emi(1200000, 0, 10), 10000);
  assert.equal(emi(0, 8.5, 20), 0);
});

test("contactPhone refuses numbers an agent couldn't call", () => {
  assert.equal(contactPhone("12345"), null);
  assert.equal(contactPhone(""), null);
  assert.equal(contactPhone(null), null);
  assert.equal(contactPhone("97400 77701"), "+919740077701");
});
