import type { LeadSource, LeadStatus } from "./shared";

// Same shapes as src/lib/leads/queries.ts in the web app.
export type Requirement = {
  id: string;
  intent: "buy" | "rent";
  property_types: string[];
  bhk_min: number | null;
  bhk_max: number | null;
  budget_min: number | null;
  budget_max: number | null;
  localities: string[];
  possession: "ready" | "under_construction" | "any";
  notes: string | null;
  is_active: boolean;
};

export type LeadListItem = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  source: LeadSource | null;
  status: LeadStatus;
  next_follow_up_at: string | null;
  last_contacted_at: string | null;
  assigned_to: string | null;
  created_at: string;
  requirements: Requirement[];
};

export type Lead = LeadListItem & {
  notes: string | null;
  lost_reason: string | null;
  properties: { id: string; title: string } | null;
};

export type Interaction = {
  id: string;
  kind: string;
  outcome: string | null;
  note: string | null;
  next_follow_up_at: string | null;
  created_at: string;
};

export type Membership = { orgId: string; orgName: string; role: string };
