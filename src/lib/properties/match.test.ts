import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesRequirement, type MatchableProperty, type MatchableRequirement } from "./match";

const flat: MatchableProperty = {
  listing_kind: "sale",
  property_type: "apartment",
  price: 15000000,
  bedrooms: 3,
  locality: "Whitefield",
  city: "Bengaluru"
};
const want: MatchableRequirement = {
  intent: "buy",
  property_types: ["apartment"],
  bhk_min: 3,
  bhk_max: 3,
  budget_min: null,
  budget_max: 16000000,
  localities: ["whitefield", "Varthur"]
};

test("matches a fitting listing", () => {
  assert.equal(matchesRequirement(flat, want), true);
  assert.equal(matchesRequirement(flat, { ...want, property_types: [], localities: [], bhk_min: null, bhk_max: null }), true);
});

test("rejects on intent, type, budget, BHK or locality", () => {
  assert.equal(matchesRequirement(flat, { ...want, intent: "rent" }), false);
  assert.equal(matchesRequirement(flat, { ...want, property_types: ["villa"] }), false);
  assert.equal(matchesRequirement(flat, { ...want, budget_max: 12000000 }), false);
  assert.equal(matchesRequirement(flat, { ...want, bhk_min: 4, bhk_max: 4 }), false);
  assert.equal(matchesRequirement(flat, { ...want, localities: ["HSR Layout"] }), false);
});

test("allows a 10% budget stretch", () => {
  assert.equal(matchesRequirement(flat, { ...want, budget_max: 14000000 }), true);
});
