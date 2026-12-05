// Reads and writes go straight to Supabase with the signed-in user's token; row-level security
// decides what each role can see, exactly as on the web.
import { groupFollowUps, searchConditions } from "./logic";
import { OPEN_STATUSES, isLeadStatus, normalizeIndianPhone, startOfIstDay, type LeadSource, type LeadStatus } from "./shared";
import { supabase } from "./supabase";
import type { Interaction, Lead, LeadListItem, Membership } from "./types";

const REQUIREMENT_COLUMNS =
  "id, intent, property_types, bhk_min, bhk_max, budget_min, budget_max, localities, possession, notes, is_active";
const LIST_COLUMNS = `id, full_name, phone, email, source, status, next_follow_up_at, last_contacted_at, assigned_to, created_at, requirements(${REQUIREMENT_COLUMNS})`;
export const PAGE_SIZE = 50;

export async function getMemberships(userId: string): Promise<Membership[]> {
  const { data, error } = await supabase
    .from("organization_members")
    .select("org_id, role, organizations(name)")
    .eq("user_id", userId)
    .order("created_at");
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

export async function listLeads(orgId: string, opts: { status: string; q: string; page: number }) {
  let query = supabase.from("leads").select(LIST_COLUMNS, { count: "exact" }).eq("org_id", orgId);
  if (opts.status === "open") query = query.in("status", OPEN_STATUSES);
  else if (isLeadStatus(opts.status)) query = query.eq("status", opts.status);
  const or = searchConditions(opts.q);
  if (or) query = query.or(or);

  const { data, count, error } = await query
    .order("next_follow_up_at", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(opts.page * PAGE_SIZE, (opts.page + 1) * PAGE_SIZE - 1);
  if (error) throw error;
  return { leads: (data ?? []) as unknown as LeadListItem[], total: count ?? 0 };
}

export async function getLead(orgId: string, id: string) {
  const [leadRes, interactionsRes] = await Promise.all([
    supabase
      .from("leads")
      .select(`${LIST_COLUMNS}, notes, lost_reason, properties(id, title)`)
      .eq("org_id", orgId)
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("lead_interactions")
      .select("id, kind, outcome, note, next_follow_up_at, created_at")
      .eq("lead_id", id)
      .order("created_at", { ascending: false })
      .limit(200)
  ]);
  if (leadRes.error) throw leadRes.error;
  if (interactionsRes.error) throw interactionsRes.error;
  if (!leadRes.data) return null;
  return { lead: leadRes.data as unknown as Lead, interactions: (interactionsRes.data ?? []) as Interaction[] };
}

/** Log a call / WhatsApp / note and set the next follow-up in one insert; a trigger updates the lead. */
export async function logInteraction(
  orgId: string,
  leadId: string,
  input: { kind: string; outcome: string | null; note: string | null; nextFollowUpAt: string | null }
) {
  const { error } = await supabase.from("lead_interactions").insert({
    org_id: orgId,
    lead_id: leadId,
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
