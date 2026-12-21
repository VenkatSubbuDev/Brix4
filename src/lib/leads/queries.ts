import { cache } from "react";
import { startOfIstDay } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { OPEN_STATUSES, isLeadSource, isLeadStatus, type IntentLevel, type LeadSource, type LeadStatus, type LeadTimeline } from "./constants";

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
  lead_score: number | null;
  is_qualified: boolean | null;
  requirements: Requirement[];
};

export type Lead = LeadListItem & {
  notes: string | null;
  lost_reason: string | null;
  property_id: string | null;
  created_by: string | null;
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
  created_by: string | null;
  created_at: string;
  properties: { id: string; title: string } | null;
};

export type TeamMember = { userId: string; name: string; role: string };

const REQUIREMENT_COLUMNS =
  "id, intent, property_types, bhk_min, bhk_max, budget_min, budget_max, localities, possession, notes, is_active";
const LIST_COLUMNS = `id, full_name, phone, email, source, status, next_follow_up_at, last_contacted_at, assigned_to, created_at, lead_score, is_qualified, requirements(${REQUIREMENT_COLUMNS})`;

export const PAGE_SIZE = 50;

/** Team members of an agency with display names. */
export const getTeam = cache(async (orgId: string): Promise<TeamMember[]> => {
  const supabase = await createClient();
  const { data: members, error } = await supabase
    .from("organization_members")
    .select("user_id, role")
    .eq("org_id", orgId)
    .order("created_at");
  if (error) throw error;

  const ids = (members ?? []).map((m) => m.user_id);
  const { data: profiles } = ids.length
    ? await supabase.from("profiles").select("id, full_name").in("id", ids)
    : { data: [] as { id: string; full_name: string | null }[] };
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));

  return (members ?? []).map((m) => ({ userId: m.user_id, role: m.role, name: names.get(m.user_id) || "Team member" }));
});

export type LeadFilters = { status?: string; source?: string; assignee?: string; q?: string; page?: string };

/** Leads for the table. RLS already limits telecallers and field agents to their own leads. */
export async function listLeads(orgId: string, filters: LeadFilters, currentUserId: string) {
  const supabase = await createClient();
  const page = Math.max(1, Number.parseInt(filters.page ?? "1", 10) || 1);

  let query = supabase.from("leads").select(LIST_COLUMNS, { count: "exact" }).eq("org_id", orgId);

  if (filters.status === "open") query = query.in("status", OPEN_STATUSES);
  // Ready to share: qualified (score 60+ with budget and locality confirmed) and still open, best first.
  else if (filters.status === "ready") query = query.eq("is_qualified", true).in("status", OPEN_STATUSES).order("lead_score", { ascending: false });
  else if (isLeadStatus(filters.status)) query = query.eq("status", filters.status);

  if (isLeadSource(filters.source)) query = query.eq("source", filters.source);

  if (filters.assignee === "me") query = query.eq("assigned_to", currentUserId);
  else if (filters.assignee === "none") query = query.is("assigned_to", null);
  else if (filters.assignee && /^[0-9a-f-]{36}$/i.test(filters.assignee)) query = query.eq("assigned_to", filters.assignee);

  const q = (filters.q ?? "").replace(/[,()%*\\]/g, " ").trim();
  if (q) {
    const digits = q.replace(/\D/g, "");
    const conditions = [`full_name.ilike.%${q}%`, `email.ilike.%${q}%`];
    if (digits.length >= 4) conditions.push(`phone_normalized.ilike.%${digits.slice(-10)}%`);
    query = query.or(conditions.join(","));
  }

  const { data, count, error } = await query
    .order("next_follow_up_at", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (error) throw error;

  return { leads: (data ?? []) as unknown as LeadListItem[], total: count ?? 0, page };
}

/** Follow-ups for the Today view: overdue, due today, next 7 days, plus new leads nobody has called yet. */
export async function getFollowUps(orgId: string, onlyUserId?: string) {
  const supabase = await createClient();
  const todayStart = startOfIstDay();
  const tomorrowStart = startOfIstDay(new Date(), 1);
  const weekEnd = startOfIstDay(new Date(), 8);

  let scheduled = supabase
    .from("leads")
    .select(LIST_COLUMNS)
    .eq("org_id", orgId)
    .in("status", OPEN_STATUSES)
    .lt("next_follow_up_at", weekEnd.toISOString())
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

  const leads = (s.data ?? []) as unknown as LeadListItem[];
  const at = (l: LeadListItem) => new Date(l.next_follow_up_at!).getTime();

  return {
    overdue: leads.filter((l) => at(l) < todayStart.getTime()),
    today: leads.filter((l) => at(l) >= todayStart.getTime() && at(l) < tomorrowStart.getTime()),
    upcoming: leads.filter((l) => at(l) >= tomorrowStart.getTime()),
    uncalled: (u.data ?? []) as unknown as LeadListItem[]
  };
}

export type TodayVisit = {
  id: string;
  scheduled_for: string;
  status: string;
  leads: { id: string; full_name: string; phone: string | null } | null;
  properties: { title: string } | null;
};

export async function getTodayVisits(orgId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("visits")
    .select("id, scheduled_for, status, leads(id, full_name, phone), properties(title)")
    .eq("org_id", orgId)
    .gte("scheduled_for", startOfIstDay().toISOString())
    .lt("scheduled_for", startOfIstDay(new Date(), 1).toISOString())
    .neq("status", "cancelled")
    .order("scheduled_for");
  if (error) throw error;
  return (data ?? []) as unknown as TodayVisit[];
}

/** One lead with its requirement and timeline. Returns null when it doesn't exist or isn't visible. */
export async function getLead(orgId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();

  const [leadRes, interactionsRes] = await Promise.all([
    supabase
      .from("leads")
      .select(`${LIST_COLUMNS}, notes, lost_reason, property_id, created_by, budget_confirmed, location_confirmed, funds_ready, timeline, intent_level, properties(id, title)`)
      .eq("org_id", orgId)
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("lead_interactions")
      .select("id, kind, outcome, note, next_follow_up_at, created_by, created_at, properties(id, title)")
      .eq("lead_id", id)
      .order("created_at", { ascending: false })
      .limit(200)
  ]);
  if (leadRes.error) throw leadRes.error;
  if (interactionsRes.error) throw interactionsRes.error;
  if (!leadRes.data) return null;

  return {
    lead: leadRes.data as unknown as Lead,
    interactions: (interactionsRes.data ?? []) as unknown as Interaction[]
  };
}

/** Properties for the "interested in" picker. */
export async function getPropertyOptions(orgId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("properties")
    .select("id, title")
    .eq("org_id", orgId)
    .not("status", "in", "(sold,rented,withdrawn)")
    .order("title")
    .limit(500);
  if (error) throw error;
  return data ?? [];
}

/** The requirement shown on a lead: the active one, else the newest. */
export function primaryRequirement(lead: Pick<LeadListItem, "requirements">) {
  return lead.requirements.find((r) => r.is_active) ?? lead.requirements[0] ?? null;
}
