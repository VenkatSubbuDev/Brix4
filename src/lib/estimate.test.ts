import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateArgs, estimateBasis, estimateProblem, toEstimate, type EstimateInput } from "./estimate";

const sell: EstimateInput = { kind: "sale", type: "apartment", city: "Pune", locality: "Baner", bhk: 2, area: 1000 };

test("asks for what each kind of estimate needs", () => {
  assert.equal(estimateProblem(sell), null);
  assert.match(estimateProblem({ ...sell, area: null })!, /area/);
  assert.match(estimateProblem({ ...sell, city: " " })!, /city/);
  assert.equal(estimateProblem({ ...sell, kind: "rent", area: null }), null);
  assert.match(estimateProblem({ ...sell, kind: "rent", bhk: null })!, /BHK/);
  assert.match(estimateProblem({ ...sell, kind: "rent", type: "plot" })!, /sale/);
  assert.match(estimateProblem({ ...sell, type: "pg_hostel" })!, /type/);
});

test("sends only what matters", () => {
  assert.deepEqual(estimateArgs(sell), { p_kind: "sale", p_city: "Pune", p_type: "apartment", p_locality: "Baner", p_bhk: null, p_area: 1000 });
  assert.equal(estimateArgs({ ...sell, kind: "rent", locality: " " }).p_locality, null);
});

test("no row means no figure, and the source is spelled out", () => {
  assert.equal(toEstimate([]), null);
  assert.equal(toEstimate(null), null);
  const e = toEstimate([{ scope: "city", homes: "7", low: "100", middle: "120", high: "150" }])!;
  assert.equal(e.homes, 7);
  assert.equal(estimateBasis(e, sell), "From 7 homes on Brix4: apartments for sale in Pune. There are too few in Baner alone.");
  assert.equal(estimateBasis({ ...e, scope: "locality" }, { ...sell, kind: "rent", locality: "baner" }), "From 7 homes on Brix4: 2 BHK apartments for rent in Baner.");
});
