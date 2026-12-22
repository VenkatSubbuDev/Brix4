// Values must match the CHECK constraints in supabase/migrations/20261129000000_schema_v2.sql.

export const LEAD_STATUSES = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "qualified", label: "Qualified" },
  { value: "follow_up", label: "Follow-up" },
  { value: "visit_scheduled", label: "Visit scheduled" },
  { value: "negotiation", label: "Negotiation" },
  { value: "won", label: "Won" },
  { value: "lost", label: "Lost" }
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number]["value"];
export const OPEN_STATUSES: LeadStatus[] = ["new", "contacted", "qualified", "follow_up", "visit_scheduled", "negotiation"];

// ---------------------------------------------------------------------------
// Qualification checklist and score. Same weights as the generated leads.lead_score column
// (supabase/migrations/20261221000000_pipeline_avatars_shares.sql); see docs/lead-pipeline.md.
// ---------------------------------------------------------------------------

export const LEAD_TIMELINES = [
  { value: "immediate", label: "Within a month", points: 25 },
  { value: "within_3_months", label: "1–3 months", points: 15 },
  { value: "within_6_months", label: "3–6 months", points: 5 },
  { value: "later", label: "Later / not sure", points: 0 }
] as const;
export type LeadTimeline = (typeof LEAD_TIMELINES)[number]["value"];

export const INTENT_LEVELS = [
  { value: "high", label: "Serious", points: 20 },
  { value: "medium", label: "Interested", points: 10 },
  { value: "low", label: "Just looking", points: 0 }
] as const;
export type IntentLevel = (typeof INTENT_LEVELS)[number]["value"];

export type Qualification = {
  budget_confirmed: boolean;
  location_confirmed: boolean;
  funds_ready: boolean;
  timeline: LeadTimeline | null;
  intent_level: IntentLevel | null;
};

export const QUALIFICATION_CHECKS = [
  { key: "budget_confirmed", label: "Budget confirmed", hint: "They gave a range that fits the market", points: 25 },
  { key: "location_confirmed", label: "Locality fixed", hint: "1–3 localities they will really take", points: 20 },
  { key: "funds_ready", label: "Money ready", hint: "Loan sanctioned, own funds, or deposit ready", points: 10 }
] as const;

export const QUALIFIED_SCORE = 60;

export function leadScore(q: Partial<Qualification>) {
  return (
    (q.budget_confirmed ? 25 : 0) +
    (q.location_confirmed ? 20 : 0) +
    (LEAD_TIMELINES.find((t) => t.value === q.timeline)?.points ?? 0) +
    (INTENT_LEVELS.find((t) => t.value === q.intent_level)?.points ?? 0) +
    (q.funds_ready ? 10 : 0)
  );
}

/** Qualified = score 60+ with budget and locality confirmed. Only these leads may be shared outside the agency. */
export const isQualified = (q: Partial<Qualification>) => !!q.budget_confirmed && !!q.location_confirmed && leadScore(q) >= QUALIFIED_SCORE;

export function scoreBand(score: number): { label: "Hot" | "Warm" | "Cold"; tone: "hot" | "warm" | "cold" } {
  return score >= 70 ? { label: "Hot", tone: "hot" } : score >= 40 ? { label: "Warm", tone: "warm" } : { label: "Cold", tone: "cold" };
}

export const LEAD_SOURCES = [
  { value: "99acres", label: "99acres" },
  { value: "magicbricks", label: "MagicBricks" },
  { value: "housing", label: "Housing.com" },
  { value: "nobroker", label: "NoBroker" },
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
  { value: "google", label: "Google" },
  { value: "website", label: "Website" },
  { value: "walk_in", label: "Walk-in" },
  { value: "referral", label: "Referral" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "other", label: "Other" }
] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number]["value"];

export const INTERACTION_KINDS = [
  { value: "call", label: "Call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "visit", label: "Visit" },
  { value: "note", label: "Note" },
  { value: "sms", label: "SMS" },
  { value: "email", label: "Email" }
] as const;
export type InteractionKind = (typeof INTERACTION_KINDS)[number]["value"] | "status_change";

export const CALL_OUTCOMES = [
  { value: "connected", label: "Spoke to them" },
  { value: "no_answer", label: "No answer" },
  { value: "busy", label: "Busy" },
  { value: "switched_off", label: "Switched off" },
  { value: "call_back_later", label: "Asked to call later" },
  { value: "not_interested", label: "Not interested" },
  { value: "wrong_number", label: "Wrong number" }
] as const;
export type CallOutcome = (typeof CALL_OUTCOMES)[number]["value"];

export const LOST_REASONS = [
  "Bought elsewhere",
  "Budget too low",
  "Not responding",
  "Plan postponed",
  "Didn't like options",
  "Wrong number",
  "Other"
];

export const PROPERTY_TYPES = [
  { value: "apartment", label: "Apartment" },
  { value: "villa", label: "Villa" },
  { value: "independent_house", label: "Independent house" },
  { value: "plot", label: "Plot" },
  { value: "commercial_office", label: "Office" },
  { value: "commercial_shop", label: "Shop" }
] as const;

export const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  manager: "Manager",
  telecaller: "Telecaller",
  field_agent: "Field agent"
};

const labelMaps = {
  status: Object.fromEntries(LEAD_STATUSES.map((s) => [s.value, s.label])),
  source: Object.fromEntries(LEAD_SOURCES.map((s) => [s.value, s.label])),
  kind: Object.fromEntries(INTERACTION_KINDS.map((s) => [s.value, s.label])),
  outcome: Object.fromEntries(CALL_OUTCOMES.map((s) => [s.value, s.label])),
  propertyType: Object.fromEntries(PROPERTY_TYPES.map((s) => [s.value, s.label]))
};

export function labelFor(kind: keyof typeof labelMaps, value: string | null | undefined) {
  if (!value) return "—";
  return labelMaps[kind][value] ?? value;
}

export const isLeadStatus = (v: unknown): v is LeadStatus => LEAD_STATUSES.some((s) => s.value === v);
export const isLeadSource = (v: unknown): v is LeadSource => LEAD_SOURCES.some((s) => s.value === v);
