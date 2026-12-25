import { createClient } from "@/lib/supabase/server";
import { isPropertyStatus } from "./constants";
import { matchesRequirement, type MatchableRequirement } from "./match";

export type Property = {
  id: string;
  title: string;
  property_type: string;
  listing_kind: "sale" | "rent";
  market: "resale" | "new_project" | null;
  city: string;
  locality: string | null;
  price: number;
  status: string;
  bedrooms: number | null;
  bathrooms: number | null;
  area_sqft: number | null;
  description: string | null;
  project_name: string | null;
  project_id: string | null;
  tower: string | null;
  floor_number: number | null;
  unit_number: string | null;
  facing: string | null;
  furnishing: string | null;
  possession: "ready" | "under_construction" | null;
  rera_number: string | null;
  is_public: boolean;
  media_urls: string[] | null;
  latitude: number | null;
  longitude: number | null;
  state: string | null;
  district: string | null;
  amenities: string[];
  video_url: string | null;
  floor_plan_url: string | null;
  maintenance_monthly: number | null;
  deposit: number | null;
  available_from: string | null;
  parking: string | null;
  pets_allowed: boolean | null;
  pg_for: string | null;
  room_sharing: number[] | null;
  meals_included: boolean | null;
  verified_at: string | null;
  featured_until: string | null;
  confirmed_at: string;
  freshness_asks: number;
  stale_hidden_at: string | null;
  created_at: string;
  updated_at: string;
};

export type PropertyPrivate = {
  owner_name: string | null;
  owner_phone: string | null;
  owner_notes: string | null;
  commission_pct: number | null;
};

export const PROPERTY_COLUMNS =
  "id, title, property_type, listing_kind, market, city, state, district, locality, price, status, bedrooms, bathrooms, area_sqft, description, project_name, project_id, tower, floor_number, unit_number, facing, furnishing, possession, rera_number, is_public, media_urls, latitude, longitude, amenities, video_url, floor_plan_url, maintenance_monthly, deposit, available_from, parking, pets_allowed, pg_for, room_sharing, meals_included, verified_at, featured_until, confirmed_at, freshness_asks, stale_hidden_at, created_at, updated_at";

export type PropertyFilters = { status?: string; kind?: string; q?: string };

export async function listProperties(orgId: string, filters: PropertyFilters) {
  const supabase = await createClient();
  let query = supabase.from("properties").select(PROPERTY_COLUMNS).eq("org_id", orgId);

  if (filters.status === "active") query = query.in("status", ["available", "token_received", "under_negotiation"]);
  else if (isPropertyStatus(filters.status)) query = query.eq("status", filters.status);
  if (filters.kind === "sale" || filters.kind === "rent") query = query.eq("listing_kind", filters.kind);

  const q = (filters.q ?? "").replace(/[,()%*\\]/g, " ").trim();
  if (q) query = query.or(`title.ilike.%${q}%,locality.ilike.%${q}%,project_name.ilike.%${q}%`);

  const { data, error } = await query.order("updated_at", { ascending: false }).limit(500);
  if (error) throw error;
  return (data ?? []) as Property[];
}

export async function getProperty(orgId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const [p, priv, interested] = await Promise.all([
    supabase.from("properties").select(PROPERTY_COLUMNS).eq("org_id", orgId).eq("id", id).maybeSingle(),
    supabase.from("property_private").select("owner_name, owner_phone, owner_notes, commission_pct").eq("property_id", id).maybeSingle(),
    supabase.from("leads").select("id, full_name, status, phone").eq("org_id", orgId).eq("property_id", id).order("created_at", { ascending: false }).limit(50)
  ]);
  if (p.error) throw p.error;
  if (!p.data) return null;
  const property = p.data as Property;
  return {
    property,
    ownerDetails: (priv.data ?? null) as PropertyPrivate | null,
    interestedLeads: interested.data ?? [],
    matchingLeads: await getMatchingLeads(orgId, property)
  };
}

type RequirementWithLead = MatchableRequirement & {
  leads: { id: string; full_name: string; phone: string | null; status: string } | null;
};

/** Open leads whose active requirement fits this listing. */
export async function getMatchingLeads(orgId: string, property: Property) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("requirements")
    .select("intent, property_types, bhk_min, bhk_max, budget_min, budget_max, localities, leads!inner(id, full_name, phone, status)")
    .eq("org_id", orgId)
    .eq("is_active", true)
    .eq("intent", property.listing_kind === "sale" ? "buy" : "rent")
    .not("leads.status", "in", "(won,lost)")
    .limit(1000);
  const rows = (data ?? []) as unknown as RequirementWithLead[];
  return rows.filter((r) => r.leads && matchesRequirement(property, r)).map((r) => r.leads!);
}

/** Listings that fit a lead's requirement (available ones only). */
export async function getMatchingProperties(orgId: string, requirement: MatchableRequirement) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("properties")
    .select(PROPERTY_COLUMNS)
    .eq("org_id", orgId)
    .eq("status", "available")
    .eq("listing_kind", requirement.intent === "buy" ? "sale" : "rent")
    .order("created_at", { ascending: false }) // newest first: the lead page shows only the top 8
    .limit(500);
  return ((data ?? []) as Property[]).filter((p) => matchesRequirement(p, requirement));
}
