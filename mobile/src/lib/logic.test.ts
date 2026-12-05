/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { describeRequirement, formatStatusNote, groupFollowUps, searchConditions, validateNewLead } from "./logic";
import type { LeadListItem, Requirement } from "./types";

const lead = (id: string, next: string | null): LeadListItem => ({
  id,
  full_name: id,
  phone: null,
  email: null,
  source: null,
  status: "follow_up",
  next_follow_up_at: next,
  last_contacted_at: null,
  assigned_to: null,
  created_at: "2026-12-01T00:00:00Z",
  requirements: []
});

test("groupFollowUps splits by IST day", () => {
  // 5 Dec 2026, 10:00 IST
  const now = new Date("2026-12-05T04:30:00Z");
  const g = groupFollowUps(
    [
      lead("yesterday-late", "2026-12-04T18:00:00Z"), // 4 Dec 23:30 IST
      lead("today-early", "2026-12-04T18:45:00Z"), // 5 Dec 00:15 IST
      lead("today-late", "2026-12-05T18:00:00Z"), // 5 Dec 23:30 IST
      lead("tomorrow", "2026-12-05T18:30:00Z"), // 6 Dec 00:00 IST
      lead("unscheduled", null)
    ],
    now
  );
  assert.deepEqual(
    g.overdue.map((l) => l.id),
    ["yesterday-late"]
  );
  assert.deepEqual(
    g.today.map((l) => l.id),
    ["today-early", "today-late"]
  );
  assert.deepEqual(
    g.upcoming.map((l) => l.id),
    ["tomorrow"]
  );
});

test("searchConditions matches name, email and phone digits, and strips filter syntax", () => {
  assert.equal(searchConditions("  "), null);
  assert.equal(searchConditions("Ravi"), "full_name.ilike.%Ravi%,email.ilike.%Ravi%");
  assert.equal(
    searchConditions("+91 98450 12345"),
    "full_name.ilike.%+91 98450 12345%,email.ilike.%+91 98450 12345%,phone_normalized.ilike.%9845012345%"
  );
  assert.equal(searchConditions("a,b(c)"), "full_name.ilike.%a b c%,email.ilike.%a b c%");
});

test("describeRequirement reads like the web", () => {
  const r: Requirement = {
    id: "r",
    intent: "buy",
    property_types: ["apartment"],
    bhk_min: 3,
    bhk_max: 3,
    budget_min: 14000000,
    budget_max: 17000000,
    localities: ["Whitefield", "Varthur"],
    possession: "any",
    notes: null,
    is_active: true
  };
  assert.equal(describeRequirement(r), "3 BHK · Buy · ₹1.4 Cr–1.7 Cr · Whitefield, Varthur");
  assert.equal(describeRequirement(null), "");
});

test("formatStatusNote labels statuses but not the lost reason", () => {
  assert.equal(formatStatusNote("negotiation → lost: Bought elsewhere, new home"), "Negotiation → Lost: Bought elsewhere, new home");
  assert.equal(formatStatusNote("new → follow_up"), "New → Follow-up");
});

test("validateNewLead", () => {
  const base = { fullName: "Priya Nair", phone: "98450 12345", intent: "buy" as const, bhk: "", budgetMaxLakh: "", localities: "" };
  assert.deepEqual(validateNewLead(base), { requirement: null });
  assert.equal(validateNewLead({ ...base, fullName: " " }).error, "Enter the lead's name.");
  assert.equal(validateNewLead({ ...base, phone: "12345" }).error, "That phone number looks too short.");
  assert.deepEqual(validateNewLead({ ...base, bhk: "3", budgetMaxLakh: "1.5", localities: "HSR Layout, Koramangala ," }).requirement, {
    intent: "buy",
    bhk_min: 3,
    bhk_max: 3,
    budget_min: null,
    budget_max: 150000,
    localities: ["HSR Layout", "Koramangala"]
  });
});
