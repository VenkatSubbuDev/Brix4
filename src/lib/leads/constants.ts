// Values must match the CHECK constraints in supabase/migrations/20261129000000_schema_v2.sql.

export const LEAD_STATUSES = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "follow_up", label: "Follow-up" },
  { value: "visit_scheduled", label: "Visit scheduled" },
  { value: "negotiation", label: "Negotiation" },
  { value: "won", label: "Won" },
  { value: "lost", label: "Lost" }
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number]["value"];
export const OPEN_STATUSES: LeadStatus[] = ["new", "contacted", "follow_up", "visit_scheduled", "negotiation"];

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
