import assert from "node:assert/strict";
import { test } from "node:test";
import { districtForCity, districtsOf, matchDistrict, townsOf } from "./india-districts";
import { INDIA_STATES } from "./india-locations";

test("every state has districts, each with towns, and every main city is in one", () => {
  for (const s of INDIA_STATES) {
    const districts = districtsOf(s.code);
    assert.ok(districts.length > 0, s.name);
    assert.equal(new Set(districts).size, districts.length, s.name);
    for (const d of districts) assert.ok(townsOf(s.code, d).length > 0 && townsOf(s.code, d).every(Boolean), `${s.name}: ${d}`);
    const towns = new Set(districts.flatMap((d) => townsOf(s.code, d)));
    for (const c of s.cities) assert.ok(towns.has(c), `${c}, ${s.name}`);
  }
});

test("a city finds its district, unless that isn't certain", () => {
  assert.equal(districtForCity("KA", "bengaluru"), "Bengaluru Urban");
  assert.equal(districtForCity("KA", "Hubballi"), "Dharwad");
  // Hyderabad city spreads over three districts; the one with its name wins, and all three offer it.
  assert.equal(districtForCity("TG", "Hyderabad"), "Hyderabad");
  assert.ok(townsOf("TG", "Ranga Reddy").includes("Hyderabad"));
  assert.equal(districtForCity("DL", "Delhi"), null);
  assert.equal(districtForCity("KA", "Nowhere"), null);
  assert.equal(districtForCity(null, "Pune"), null);
});

test("names from maps match ours", () => {
  assert.equal(matchDistrict("KA", "Bangalore Urban"), "Bengaluru Urban");
  assert.equal(matchDistrict("KA", "Bengaluru Urban District"), "Bengaluru Urban");
  assert.equal(matchDistrict("MH", "Aurangabad"), "Chhatrapati Sambhajinagar");
  assert.equal(matchDistrict("BR", "Aurangabad"), "Aurangabad");
  assert.equal(matchDistrict("TG", "Medchal–Malkajgiri"), "Medchal-Malkajgiri");
  assert.equal(matchDistrict("KA", ""), null);
});
