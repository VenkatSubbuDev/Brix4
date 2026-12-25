/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { backStep, visitTab } from "./back";
import { addRecent, compareRows, hourLabel, mergeSaved, searchArgs, searchLabel, searchQuery, searchTab, splitVisits, toggleCompare, trendSeries, visitTime, visitTimeOk } from "./buyer-logic";
import { linkSide, pushTarget } from "./push-target";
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
  const f = { ...searchTab("rent", { city: "Pune", q: "Baner" }), bhk: 2 };
  assert.equal(searchQuery(f), "?kind=rent&city=Pune&q=Baner&bhk=2");
  assert.equal(searchLabel(f), "2 BHK homes for rent in Baner, Pune");
  assert.equal(searchLabel({ kind: "sale", type: "villa", max: 10000000 }), "Villas for sale across India under ₹1 Cr");
});

test("PG searches read well, reach the database, and clear when switching tabs", () => {
  const f = { ...searchTab("pg", { city: "Pune", q: null }), pgFor: "women" as const, sharing: 2, meals: true, max: 10000 };
  assert.equal(searchQuery(f), "?kind=rent&city=Pune&type=shared_living&max=10000&for=women&sharing=2&meals=1");
  assert.equal(searchLabel(f), "PGs and shared rooms for women, 2 sharing, meals included in Pune under ₹10K");
  const soon = { ...f, moveIn: "1m" as const };
  assert.ok(searchQuery(soon).endsWith("&movein=1m"));
  assert.match(searchArgs(soon, 20).p_available_by ?? "", /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(searchArgs(f, 20).p_available_by, null);
  const a = searchArgs(f, 20);
  assert.deepEqual([a.p_type, a.p_pg_for, a.p_sharing, a.p_meals], ["shared_living", "women", 2, true]);
  const rent = searchArgs(searchTab("rent", f), 20);
  assert.deepEqual([rent.p_city, rent.p_type, rent.p_pg_for, rent.p_sharing, rent.p_meals, rent.p_max], ["Pune", null, null, null, null, null]);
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

test("compare holds four homes and leaves out rows nobody has", () => {
  assert.deepEqual(toggleCompare(["a", "b"], "a"), ["b"]);
  assert.deepEqual(toggleCompare(["a"], "b"), ["a", "b"]);
  assert.equal(toggleCompare(["a", "b", "c", "d"], "e"), null);
  const home = { price: 32000, listing_kind: "rent" as const, property_type: "apartment", bedrooms: 2, bathrooms: null, area_sqft: 950, furnishing: null, locality: "Baner", city: "Pune", verified: false, agency_name: "Sample", posted_by: "agent" as const };
  const rows = compareRows([{ ...home, amenities: ["gym"] }, home]);
  assert.deepEqual(rows.find((r) => r.label === "Gym")?.values, ["Yes", "—"]);
  assert.equal(rows.some((r) => r.label === "Bathrooms" || r.label === "Price per sq ft"), false);
});

test("a price trend needs two months and measures first to last", () => {
  const month = (m: string, rent: number | null) => ({ month: m, median_rent: rent, sale_price_per_sqft: null });
  assert.equal(trendSeries([month("2026-10-01", 20000), month("2026-11-01", null)], "rent"), null);
  const s = trendSeries([month("2026-09-01", 20000), month("2026-10-01", null), month("2026-11-01", 25000)], "rent");
  assert.equal(s?.change, 25);
  assert.deepEqual(s?.bars.map((b) => b.share), [0.8, 1]);
  assert.equal(trendSeries([month("2026-09-01", 1), month("2026-11-01", 2)], "sale"), null);
});

test("visit times are India time and at least an hour ahead", () => {
  const now = new Date("2026-12-25T05:00:00Z"); // 10:30 am in India
  assert.equal(visitTime(now, 0, 11).toISOString(), "2026-12-25T05:30:00.000Z");
  assert.equal(visitTimeOk(now, visitTime(now, 0, 11)), false);
  assert.equal(visitTimeOk(now, visitTime(now, 0, 12)), true);
  assert.equal(visitTime(now, 1, 9).toISOString(), "2026-12-26T03:30:00.000Z");
  assert.deepEqual([9, 12, 19].map(hourLabel), ["9 am", "12 pm", "7 pm"]);
});

test("a tapped notification opens its own page, and only Brix4 links count", () => {
  const id = "00000000-0000-4000-8000-0000000000a1";
  assert.deepEqual(pushTarget(`https://agent.brix4.com/dashboard/leads/${id}`), { mode: "agent", name: "lead", id });
  assert.deepEqual(pushTarget(`https://agent.brix4.com/dashboard/messages/${id}`), { mode: "agent", name: "chat", id });
  assert.deepEqual(pushTarget("https://agent.brix4.com/dashboard/visits"), { mode: "agent", name: "visits" });
  assert.deepEqual(pushTarget("https://agent.brix4.com/dashboard/properties"), { mode: "agent", name: "properties" });
  assert.deepEqual(pushTarget(`https://agent.brix4.com/dashboard/rentals/${id}`), { mode: "agent", name: "rentals" });
  assert.deepEqual(pushTarget(`https://brix4.com/account/messages/${id}`), { mode: "buyer", name: "chat", id });
  assert.deepEqual(pushTarget("https://brix4.com/explore?kind=rent&city=Pune"), { mode: "buyer", name: "search", query: "?kind=rent&city=Pune" });
  assert.deepEqual(pushTarget("https://brix4.com/my-listings"), { mode: "buyer", name: "posts" });
  assert.equal(pushTarget(`https://brix4.com/my-listings/messages/${id}`)?.name, "web");
  for (const bad of [undefined, 5, "", "https://evil.example/dashboard/leads/x", "https://brix4.com.evil.example/explore", "javascript:alert(1)", "https://agent.brix4.com/dashboard/leads/x"]) assert.equal(pushTarget(bad), null);
});

test("each side of the app lists its own notifications", () => {
  assert.equal(linkSide("https://agent.brix4.com/dashboard/visits"), "agent");
  assert.equal(linkSide("https://brix4.com/my-listings"), "buyer");
  assert.equal(linkSide(null), "buyer");
});
