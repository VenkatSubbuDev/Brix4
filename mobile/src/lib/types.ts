import type { IntentLevel, LeadSource, LeadStatus, LeadTimeline } from "./shared";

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
  lead_score?: number | null;
  is_qualified?: boolean | null;
  requirements: Requirement[];
};

export type Lead = LeadListItem & {
  notes: string | null;
  lost_reason: string | null;
  budget_confirmed: boolean;
  location_confirmed: boolean;
  funds_ready: boolean;
  timeline: LeadTimeline | null;
  intent_level: IntentLevel | null;
  properties: { id: string; title: string } | null;
};

export type Interaction = {
  id: string;
  kind: string;
  outcome: string | null;
  note: string | null;
  next_follow_up_at: string | null;
  created_at: string;
  properties?: { id: string; title: string } | null;
};

export type Membership = { orgId: string; orgName: string; role: string };

export type Property = {
  id: string;
  title: string;
  property_type: string;
  listing_kind: "sale" | "rent";
  city: string;
  state: string | null;
  locality: string | null;
  price: number;
  status: string;
  bedrooms: number | null;
  area_sqft: number | null;
  furnishing: string | null;
  possession: string | null;
  pg_for: string | null;
  room_sharing: number[] | null;
  meals_included: boolean | null;
  description: string | null;
  is_public: boolean;
  media_urls: string[] | null;
  latitude: number | null;
  longitude: number | null;
  district: string | null;
  available_from: string | null;
  confirmed_at: string;
  freshness_asks: number;
  stale_hidden_at: string | null;
};

export type DashboardStats = { openLeads: number; newThisWeek: number; wonThisMonth: number; activeListings: number };

export type OrgProfile = { name: string; slug: string | null; city: string | null; state: string | null };
