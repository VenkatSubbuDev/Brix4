import assert from "node:assert/strict";
import { test } from "node:test";
import { INDIA_STATES, canonicalCity, citySuggestions, stateByCode, stateForCity } from "./india-locations";

test("old and lowercase city names are saved one way", () => {
  assert.equal(canonicalCity(" bangalore "), "Bengaluru");
  assert.equal(canonicalCity("Gurgaon"), "Gurugram");
  assert.equal(canonicalCity("navi mumbai"), "Navi Mumbai");
  assert.equal(canonicalCity("hyderabad"), "Hyderabad");
  assert.equal(canonicalCity("kolar gold fields"), "Kolar Gold Fields");
  assert.equal(canonicalCity(""), "");
});

test("a known city fills in its state", () => {
  assert.equal(stateForCity("bangalore")?.name, "Karnataka");
  assert.equal(stateForCity("Noida")?.name, "Uttar Pradesh");
  assert.equal(stateForCity("Somewhere New"), null);
});

test("Vercel region codes map to states, including older codes", () => {
  assert.equal(stateByCode("KA")?.name, "Karnataka");
  assert.equal(stateByCode("ts")?.name, "Telangana");
  assert.equal(stateByCode(null), null);
});

test("every state and union territory is listed once, each with cities", () => {
  assert.equal(INDIA_STATES.length, 36);
  assert.equal(new Set(INDIA_STATES.map((s) => s.code)).size, 36);
  assert.ok(INDIA_STATES.every((s) => s.cities.length > 0));
  assert.ok(citySuggestions("Karnataka").includes("Mysuru"));
  assert.ok(citySuggestions().length > 200);
});
