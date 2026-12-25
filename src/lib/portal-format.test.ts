import assert from "node:assert/strict";
import { test } from "node:test";
import { describeSearch, filtersToQuery, listingHeadline, listingPrice, parseFilters, previewOnly, type PortalListingDetail } from "./portal-format";
import { roomLine } from "./properties/constants";
import { fieldsFromForm } from "./properties/form-fields";

test("the PG tab becomes rent plus PGs and shared rooms, and survives a round trip", () => {
  const f = parseFilters({ kind: "pg", city: "Pune", for: "women", sharing: "2", meals: "1" });
  assert.deepEqual([f.kind, f.type, f.pgFor, f.sharing, f.meals], ["rent", "shared_living", "women", 2, true]);
  assert.equal(describeSearch(f), "PGs and shared rooms for women, 2 sharing, meals included in Pune");
  const q = filtersToQuery(f);
  assert.equal(q, "?kind=rent&city=Pune&type=shared_living&for=women&sharing=2&meals=1");
  assert.deepEqual(parseFilters(Object.fromEntries(new URLSearchParams(q))), f);
});

test("PG choices are dropped from other searches, and nonsense is ignored", () => {
  const f = parseFilters({ kind: "rent", type: "apartment", for: "women", sharing: "2", meals: "1" });
  assert.deepEqual([f.pgFor, f.sharing, f.meals], [null, null, false]);
  const g = parseFilters({ kind: "pg", for: "dogs", sharing: "9" });
  assert.deepEqual([g.pgFor, g.sharing], [null, null]);
  assert.equal(describeSearch(parseFilters({ kind: "rent", type: "apartment", city: "Pune" })), "Apartments for rent in Pune");
});

test("PG rent is per bed, and cards show who it is for", () => {
  assert.equal(listingPrice({ price: 8000, listing_kind: "rent", property_type: "pg_hostel" }), "₹8K/month per bed");
  assert.equal(listingPrice({ price: 12000, listing_kind: "rent", property_type: "shared_room" }), "₹12K/month");
  assert.equal(listingHeadline({ property_type: "shared_room", bedrooms: 3 }), "Room in a shared 3 BHK");
  assert.equal(roomLine({ pg_for: "women", room_sharing: [2, 1], meals_included: true }), "Women only · Private room, 2 sharing · Meals included");
  assert.equal(roomLine({ pg_for: null, room_sharing: null, meals_included: null }), "");
});

test("signed out, the property page leaves PG details out", () => {
  const p = previewOnly({ pg_for: "women", room_sharing: [2], meals_included: true, media_urls: [] } as unknown as PortalListingDetail);
  assert.deepEqual([p.pg_for, p.room_sharing, p.meals_included], [null, null, null]);
});

test("the listing form saves PG details only for PGs and shared rooms", () => {
  const fd = (type: string) => {
    const f = new FormData();
    for (const [k, v] of Object.entries({ title: "T", city: "Pune", price: "8000", property_type: type, listing_kind: "rent", pg_for: "women", meals_included: "no" })) f.set(k, v);
    for (const v of ["2", "1", "7"]) f.append("room_sharing", v);
    return fieldsFromForm(f).fields!;
  };
  const pg = fd("pg_hostel");
  assert.deepEqual([pg.pg_for, pg.room_sharing, pg.meals_included], ["women", [1, 2], false]);
  const flat = fd("apartment");
  assert.deepEqual([flat.pg_for, flat.room_sharing, flat.meals_included], [null, null, null]);
});

test("move-in survives a round trip, and the date shows before signing in", () => {
  const f = parseFilters({ kind: "rent", movein: "1m" });
  assert.equal(f.moveIn, "1m");
  assert.equal(filtersToQuery(f), "?kind=rent&movein=1m");
  assert.equal(parseFilters({ movein: "never" }).moveIn, null);
  assert.equal(previewOnly({ available_from: "2027-02-25", media_urls: [] } as unknown as PortalListingDetail).available_from, "2027-02-25");
});

test("the listing form keeps a known district, and touches the map pin only when it was just set", () => {
  const fd = (extra: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries({ title: "T", city: "Bengaluru", state: "Karnataka", price: "8000", property_type: "apartment", ...extra })) f.set(k, v);
    return fieldsFromForm(f).fields!;
  };
  assert.equal(fd({ district: "Bengaluru Urban" }).district, "Bengaluru Urban");
  assert.equal(fd({ district: "Pune" }).district, null);
  assert.ok(!("latitude" in fd({})));
  assert.deepEqual([fd({ latitude: "12.9", longitude: "77.7" }).latitude, fd({ latitude: "12.9", longitude: "77.7" }).longitude], [12.9, 77.7]);
  assert.ok(!("latitude" in fd({ latitude: "12.9", longitude: "x" })));
});
