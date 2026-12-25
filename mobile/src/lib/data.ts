// Reads and writes go straight to Supabase with the signed-in user's token; row-level security
// decides what each role can see, exactly as on the web.
import { SCORE_RANGE, groupFollowUps, searchConditions, type LeadFilter } from "./logic";
import {
  DEFAULT_TEMPLATES,
  OPEN_STATUSES,
  isLeadStatus,
  isQualified,
  matchesRequirement,
  normalizeIndianPhone,
  startOfIstDay,
  type LeadSource,
  type LeadStatus,
  type MatchableRequirement,
  type Qualification,
  type MessageTemplate,
  AVAILABILITY_COLUMNS, availabilityUpdate, type AvailabilityChoice
} from "./shared";
import { supabase } from "./supabase";
import type { DashboardStats, Interaction, Lead, LeadListItem, Membership, OrgProfile, Property } from "./types";

const REQUIREMENT_COLUMNS =
  "id, intent, property_types, bhk_min, bhk_max, budget_min, budget_max, localities, possession, notes, is_active";
const LIST_COLUMNS = `id, full_name, phone, email, source, status, next_follow_up_at, last_contacted_at, assigned_to, created_at, lead_score, is_qualified, requirements(${REQUIREMENT_COLUMNS})`;
export const PAGE_SIZE = 50;

export async function getMemberships(userId: string): Promise<Membership[]> {
  const query = () =>
    supabase
      .from("organization_members")
      .select("org_id, role, organizations!inner(name, kind)")
      .eq("user_id", userId)
      .neq("organizations.kind", "owner") // a private owner's brix4.com account isn't an agency
      .order("created_at");
  let { data, error } = await query();
  if (!error && !data?.length) {
    // Sign-up doesn't create an agency any more (brix4.com buyers don't need one); create it on first app start.
    const ensured = await supabase.rpc("ensure_my_agency");
    if (ensured.error) throw ensured.error;
    ({ data, error } = await query());
  }
  if (error) throw error;
  return (data ?? []).map((m) => {
    const org = m.organizations as unknown as { name: string } | null;
    return { orgId: m.org_id, role: m.role, orgName: org?.name ?? "My agency" };
  });
}

export async function getFollowUps(orgId: string, onlyUserId?: string) {
  let scheduled = supabase
    .from("leads")
    .select(LIST_COLUMNS)
    .eq("org_id", orgId)
    .in("status", OPEN_STATUSES)
    .lt("next_follow_up_at", startOfIstDay(new Date(), 8).toISOString())
    .order("next_follow_up_at")
    .limit(300);
  let uncalled = supabase
    .from("leads")
    .select(LIST_COLUMNS)
    .eq("org_id", orgId)
    .eq("status", "new")
    .is("next_follow_up_at", null)
    .order("created_at", { ascending: false })
    .limit(50);
  if (onlyUserId) {
    scheduled = scheduled.eq("assigned_to", onlyUserId);
    uncalled = uncalled.eq("assigned_to", onlyUserId);
  }
  const [s, u] = await Promise.all([scheduled, uncalled]);
  if (s.error) throw s.error;
  if (u.error) throw u.error;
  return {
    ...groupFollowUps((s.data ?? []) as unknown as LeadListItem[]),
    uncalled: (u.data ?? []) as unknown as LeadListItem[]
  };
}

export async function listLeads(orgId: string, opts: LeadFilter & { q: string; page: number }) {
  let query = supabase.from("leads").select(LIST_COLUMNS, { count: "exact" }).eq("org_id", orgId);
  if (opts.status === "open") query = query.in("status", OPEN_STATUSES);
  // "Ready to share": qualified (score 60+ with budget and locality confirmed) and still open.
  else if (opts.status === "ready") query = query.eq("is_qualified", true).in("status", OPEN_STATUSES);
  else if (isLeadStatus(opts.status)) query = query.eq("status", opts.status);
  if (opts.source) query = query.eq("source", opts.source);
  if (opts.band !== "all") {
    const [from, below] = SCORE_RANGE[opts.band];
    query = query.gte("lead_score", from).lt("lead_score", below);
  }
  const or = searchConditions(opts.q);
  if (or) query = query.or(or);
  if (opts.sort === "score") query = query.order("lead_score", { ascending: false });
  if (opts.sort !== "newest") query = query.order("next_follow_up_at", { ascending: true, nullsFirst: false });

  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .range(opts.page * PAGE_SIZE, (opts.page + 1) * PAGE_SIZE - 1);
  if (error) throw error;
  return { leads: (data ?? []) as unknown as LeadListItem[], total: count ?? 0 };
}

export async function getLead(orgId: string, id: string) {
  const [leadRes, interactionsRes] = await Promise.all([
    supabase
      .from("leads")
      .select(`${LIST_COLUMNS}, notes, lost_reason, budget_confirmed, location_confirmed, funds_ready, timeline, intent_level, properties(id, title)`)
      .eq("org_id", orgId)
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("lead_interactions")
      .select("id, kind, outcome, note, next_follow_up_at, created_at, properties(id, title)")
      .eq("lead_id", id)
      .order("created_at", { ascending: false })
      .limit(200)
  ]);
  if (leadRes.error) throw leadRes.error;
  if (interactionsRes.error) throw interactionsRes.error;
  if (!leadRes.data) return null;
  return { lead: leadRes.data as unknown as Lead, interactions: (interactionsRes.data ?? []) as unknown as Interaction[] };
}

/** Log a call / WhatsApp / note and set the next follow-up in one insert; a trigger updates the lead. */
export async function logInteraction(
  orgId: string,
  leadId: string,
  input: { kind: string; outcome: string | null; note: string | null; nextFollowUpAt: string | null; propertyId?: string | null }
) {
  const { error } = await supabase.from("lead_interactions").insert({
    org_id: orgId,
    lead_id: leadId,
    property_id: input.propertyId ?? null,
    kind: input.kind,
    outcome: input.kind === "call" ? input.outcome : null,
    note: input.note,
    next_follow_up_at: input.nextFollowUpAt
  });
  if (error) throw new Error(error.code === "42501" ? "You can't update this lead." : error.message);
  // First contact moves a new lead along the pipeline (same as the web).
  if (input.outcome === "connected" || input.kind === "whatsapp") {
    await supabase.from("leads").update({ status: "contacted" }).eq("id", leadId).eq("status", "new");
  }
}

export async function changeStatus(orgId: string, leadId: string, status: LeadStatus, lostReason: string | null) {
  const { data, error } = await supabase
    .from("leads")
    .update({ status, lost_reason: status === "lost" ? lostReason : null })
    .eq("id", leadId)
    .eq("org_id", orgId)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("You can't edit this lead.");
}

/**
 * Saves the qualification checklist. The database works out lead_score / is_qualified; a New or Contacted
 * lead that now qualifies moves to the Qualified stage (brokers can still change the stage by hand).
 */
export async function saveQualification(orgId: string, leadId: string, q: Qualification, currentStatus: LeadStatus) {
  const update: Record<string, unknown> = { ...q };
  if (isQualified(q) && (currentStatus === "new" || currentStatus === "contacted")) update.status = "qualified";
  const { data, error } = await supabase.from("leads").update(update).eq("id", leadId).eq("org_id", orgId).select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("You can't edit this lead.");
}

export type NewLead = {
  full_name: string;
  phone: string | null;
  source: LeadSource | null;
  notes: string | null;
  next_follow_up_at: string | null;
  assigned_to: string | null;
};

export async function createLead(
  orgId: string,
  lead: NewLead,
  requirement: Record<string, unknown> | null
): Promise<{ id?: string; error?: string; existingLeadId?: string }> {
  const { data, error } = await supabase.from("leads").insert({ ...lead, org_id: orgId }).select("id").single();
  if (error) {
    if (error.code !== "23505") return { error: error.message };
    const normalized = normalizeIndianPhone(lead.phone);
    const { data: existing } = normalized
      ? await supabase.from("leads").select("id, full_name").eq("org_id", orgId).eq("phone_normalized", normalized).maybeSingle()
      : { data: null };
    return existing
      ? { error: `${existing.full_name} already has this phone number.`, existingLeadId: existing.id }
      : { error: "This phone number is already a lead in your agency, assigned to someone else." };
  }
  if (requirement) {
    const { error: reqError } = await supabase.from("requirements").insert({ ...requirement, org_id: orgId, lead_id: data.id });
    if (reqError) return { id: data.id, error: `Lead saved, but the requirement wasn't: ${reqError.message}` };
  }
  return { id: data.id };
}

// ---------------------------------------------------------------------------
// Home, properties, templates (same queries as the web's src/lib/dashboard.ts and src/lib/properties/queries.ts)
// ---------------------------------------------------------------------------

const PROPERTY_COLUMNS =
  "id, title, property_type, listing_kind, city, state, locality, price, status, bedrooms, area_sqft, furnishing, possession, pg_for, room_sharing, meals_included, description, is_public, media_urls, latitude, longitude, district, " + AVAILABILITY_COLUMNS;
const ACTIVE_PROPERTY_STATUSES = ["available", "token_received", "under_negotiation"];

export async function getDashboardStats(orgId: string, onlyUserId?: string): Promise<DashboardStats> {
  const weekAgo = startOfIstDay(new Date(), -6).toISOString();
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  const monthStart = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 3600 * 1000).toISOString();
  const leads = () => {
    const q = supabase.from("leads").select("id", { count: "exact", head: true }).eq("org_id", orgId);
    return onlyUserId ? q.eq("assigned_to", onlyUserId) : q;
  };
  const [open, fresh, won, listings] = await Promise.all([
    leads().in("status", OPEN_STATUSES),
    leads().gte("created_at", weekAgo),
    leads().eq("status", "won").gte("updated_at", monthStart),
    supabase.from("properties").select("id", { count: "exact", head: true }).eq("org_id", orgId).in("status", ACTIVE_PROPERTY_STATUSES)
  ]);
  return {
    openLeads: open.count ?? 0,
    newThisWeek: fresh.count ?? 0,
    wonThisMonth: won.count ?? 0,
    activeListings: listings.count ?? 0
  };
}

export async function getProfileName(userId: string) {
  const { data } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  return (data?.full_name as string | null) ?? null;
}

/** Name and photo for headers. */
export async function getProfileCard(userId: string): Promise<{ name: string | null; avatarUrl: string | null }> {
  const { data } = await supabase.from("profiles").select("full_name, avatar_url").eq("id", userId).maybeSingle();
  return { name: (data?.full_name as string | null) ?? null, avatarUrl: (data?.avatar_url as string | null) ?? null };
}

export type MyProfile = { full_name: string; phone: string; city: string; avatar_url: string | null };

export async function getMyProfile(userId: string): Promise<MyProfile> {
  const { data, error } = await supabase.from("profiles").select("full_name, phone, city, avatar_url").eq("id", userId).maybeSingle();
  if (error) throw error;
  return { full_name: data?.full_name ?? "", phone: data?.phone ?? "", city: data?.city ?? "", avatar_url: data?.avatar_url ?? null };
}

export async function saveMyProfile(userId: string, p: MyProfile) {
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: p.full_name.trim(), phone: normalizeIndianPhone(p.phone) ?? null, city: p.city.trim() || null })
    .eq("id", userId);
  if (error) throw error;
}

export async function getOrgProfile(orgId: string): Promise<OrgProfile | null> {
  const { data } = await supabase.from("organizations").select("name, slug, city, state").eq("id", orgId).maybeSingle();
  return (data as OrgProfile | null) ?? null;
}

export type NewProperty = {
  title: string;
  property_type: string;
  listing_kind: "sale" | "rent";
  price: number;
  city: string;
  state: string | null;
  locality: string | null;
  bedrooms: number | null;
  area_sqft: number | null;
  pg_for: string | null;
  room_sharing: number[] | null;
  meals_included: boolean | null;
  is_public: boolean;
  latitude: number | null;
  longitude: number | null;
  district: string | null;
  available_from: string | null;
};

/** Saves a listing (and the private owner details, if given). Same rules as the web's createProperty. */
/** The database's listing-limit error without its code word. */
function listingError(message: string, hint = "Change your plan at agent.brix4.com (Plan & billing).") {
  return message.startsWith("PLAN_LIMIT: ") ? `${message.slice(12)} ${hint}` : message;
}

export async function createProperty(
  orgId: string,
  p: NewProperty,
  owner: { owner_name: string | null; owner_phone: string | null },
  limitHint?: string
): Promise<{ id?: string; error?: string }> {
  const { data, error } = await supabase
    .from("properties")
    .insert({ ...p, org_id: orgId, status: "available" })
    .select("id")
    .single();
  if (error) return { error: listingError(error.message, limitHint) };
  if (owner.owner_name || owner.owner_phone) {
    const { error: ownerError } = await supabase.from("property_private").upsert({ property_id: data.id, org_id: orgId, ...owner });
    if (ownerError) return { id: data.id, error: `Listing saved, but the owner details weren't: ${ownerError.message}` };
  }
  return { id: data.id };
}

/** Still available, sold, rented (with the day it is free again) or show again. Returns what went wrong, or null. */
export async function setAvailability(orgId: string, id: string, choice: AvailabilityChoice, freeFrom: string | null, limitHint?: string): Promise<string | null> {
  const { data, error } = await supabase.from("properties").update(availabilityUpdate(choice, freeFrom)).eq("id", id).eq("org_id", orgId).select("id");
  if (error) return listingError(error.message, limitHint);
  return data?.length ? null : "You can't edit this listing.";
}

export async function listProperties(orgId: string, opts: { status: string; q: string }) {
  let query = supabase.from("properties").select(PROPERTY_COLUMNS).eq("org_id", orgId);
  if (opts.status === "active") query = query.in("status", ACTIVE_PROPERTY_STATUSES);
  else if (opts.status !== "all") query = query.eq("status", opts.status);
  const q = opts.q.replace(/[,()%*\\]/g, " ").trim();
  if (q) query = query.or(`title.ilike.%${q}%,locality.ilike.%${q}%,project_name.ilike.%${q}%`);
  const { data, error } = await query.order("updated_at", { ascending: false }).limit(200);
  if (error) throw error;
  return (data ?? []) as unknown as Property[];
}

export async function getProperty(orgId: string, id: string) {
  const { data, error } = await supabase.from("properties").select(PROPERTY_COLUMNS).eq("org_id", orgId).eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as unknown as Property | null) ?? null;
}

/** Everyone who enquired, chatted or booked a visit about a listing, most promising first. */
export async function getListingLeads(orgId: string, propertyId: string): Promise<LeadListItem[]> {
  const about = (table: "lead_interactions" | "conversations" | "visits") =>
    supabase.from(table).select("lead_id").eq("org_id", orgId).eq("property_id", propertyId).not("lead_id", "is", null).limit(300);
  const found = await Promise.all([
    about("lead_interactions").is("created_by", null), // the customer's own enquiries, not listings the agent sent them
    about("conversations"),
    about("visits")
  ]);
  const failed = found.find((r) => r.error);
  if (failed?.error) throw failed.error;
  const ids = [...new Set(found.flatMap((r) => (r.data ?? []) as { lead_id: string }[]).map((r) => r.lead_id))].slice(0, 200);
  const { data, error } = await supabase
    .from("leads")
    .select(LIST_COLUMNS)
    .eq("org_id", orgId)
    .or(ids.length ? `property_id.eq.${propertyId},id.in.(${ids.join(",")})` : `property_id.eq.${propertyId}`)
    .order("lead_score", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as unknown as LeadListItem[];
}

/** Open leads whose active requirement fits a listing. */
export async function getMatchingLeads(orgId: string, p: Property) {
  const { data } = await supabase
    .from("requirements")
    .select("intent, property_types, bhk_min, bhk_max, budget_min, budget_max, localities, leads!inner(id, full_name, phone, status)")
    .eq("org_id", orgId)
    .eq("is_active", true)
    .eq("intent", p.listing_kind === "sale" ? "buy" : "rent")
    .not("leads.status", "in", "(won,lost)")
    .limit(1000);
  type Row = MatchableRequirement & { leads: { id: string; full_name: string; phone: string | null; status: string } | null };
  return ((data ?? []) as unknown as Row[])
    .filter((r) => r.leads && matchesRequirement(p, r))
    .map((r) => ({ ...r.leads!, requirement: r as MatchableRequirement }));
}

/** Available listings that fit a lead's requirement. */
export async function getMatchingProperties(orgId: string, r: MatchableRequirement) {
  const { data } = await supabase
    .from("properties")
    .select(PROPERTY_COLUMNS)
    .eq("org_id", orgId)
    .eq("status", "available")
    .eq("listing_kind", r.intent === "buy" ? "sale" : "rent")
    .limit(500);
  return ((data ?? []) as unknown as Property[]).filter((p) => matchesRequirement(p, r));
}

export async function getTemplates(orgId: string): Promise<MessageTemplate[]> {
  const { data } = await supabase.from("message_templates").select("id, name, body").eq("org_id", orgId).order("created_at");
  return data?.length ? (data as MessageTemplate[]) : DEFAULT_TEMPLATES;
}

/** Marks the user active for the admin panel (platform only; the phone app sends no location). */
export async function recordActivity(platform: "android" | "ios" | "web") {
  await supabase.rpc("record_activity", { p_platform: platform });
}

/** Public site of an agency: https://<slug>.brix4.com (EXPO_PUBLIC_ROOT_DOMAIN overrides the domain). */
export function siteUrl(slug: string) {
  return `https://${slug}.${process.env.EXPO_PUBLIC_ROOT_DOMAIN || "brix4.com"}`;
}
