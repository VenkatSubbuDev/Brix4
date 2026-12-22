// Site visits and deals: the same tables and rules as agent.brix4.com/dashboard/visits and /deals.
import { commission, paymentStatus, startOfIstDay } from "./shared";
import { supabase } from "./supabase";

export type VisitTab = "upcoming" | "feedback" | "done" | "all";
export type Visit = {
  id: string;
  scheduled_for: string;
  status: "scheduled" | "completed" | "cancelled" | "no_show";
  notes: string | null;
  feedback: "liked" | "not_liked" | "maybe" | null;
  feedback_reason: string | null;
  assigned_to: string | null;
  leads: { id: string; full_name: string; phone: string | null } | null;
  properties: { id: string; title: string; locality: string | null } | null;
};

const VISIT_COLUMNS =
  "id, scheduled_for, status, notes, feedback, feedback_reason, assigned_to, leads(id, full_name, phone), properties(id, title, locality)";

/** Upcoming: from today. Needs feedback: scheduled visits whose time has passed. Done: completed or no-show. */
export async function listVisits(orgId: string, tab: VisitTab, now = new Date()) {
  let q = supabase.from("visits").select(VISIT_COLUMNS).eq("org_id", orgId);
  if (tab === "upcoming") q = q.eq("status", "scheduled").gte("scheduled_for", startOfIstDay(now).toISOString()).order("scheduled_for");
  else if (tab === "feedback") q = q.eq("status", "scheduled").lt("scheduled_for", now.toISOString()).order("scheduled_for", { ascending: false });
  else if (tab === "done") q = q.in("status", ["completed", "no_show"]).order("scheduled_for", { ascending: false });
  else q = q.order("scheduled_for", { ascending: false });
  const { data, error } = await q.limit(200);
  if (error) throw error;
  return (data ?? []) as unknown as Visit[];
}

/** Schedules a visit for a lead and moves an early-stage lead to "Visit scheduled" (as on the web). */
export async function scheduleVisit(orgId: string, userId: string, leadId: string, when: Date, propertyId: string | null, notes: string) {
  const { error } = await supabase.from("visits").insert({
    org_id: orgId,
    lead_id: leadId,
    property_id: propertyId,
    scheduled_for: when.toISOString(),
    notes: notes.trim() || null,
    assigned_to: userId,
    status: "scheduled"
  });
  if (error) throw error;
  await supabase
    .from("leads")
    .update({ status: "visit_scheduled", next_follow_up_at: when.toISOString() })
    .eq("id", leadId)
    .eq("org_id", orgId)
    .in("status", ["new", "contacted", "qualified", "follow_up"]);
}

/** Marks a visit done (with the buyer's reaction), no-show or cancelled, and notes it on the lead. */
export async function updateVisit(
  orgId: string,
  id: string,
  status: "completed" | "no_show" | "cancelled",
  feedback: Visit["feedback"],
  reason: string
) {
  const { data, error } = await supabase
    .from("visits")
    .update({ status, feedback: status === "completed" ? feedback : null, feedback_reason: reason.trim() || null })
    .eq("id", id)
    .eq("org_id", orgId)
    .select("lead_id");
  if (error) throw error;
  if (!data?.length) throw new Error("You can't edit this visit.");
  const leadId = data[0].lead_id as string | null;
  if (leadId && status === "completed") {
    const label = feedback === "liked" ? "liked it" : feedback === "not_liked" ? "didn't like it" : "is unsure";
    await supabase.from("lead_interactions").insert({
      org_id: orgId,
      lead_id: leadId,
      kind: "visit",
      note: `Site visit done: buyer ${label}${reason.trim() ? `. ${reason.trim()}` : ""}`
    });
  }
}

export type Deal = {
  id: string;
  status: string;
  deal_value: number | null;
  token_amount: number | null;
  token_date: string | null;
  agreement_date: string | null;
  registration_date: string | null;
  commission_pct: number | null;
  commission_amount: number | null;
  co_broker_name: string | null;
  co_broker_share_pct: number | null;
  commission_received: number;
  payment_status: "pending" | "partial" | "received";
  notes: string | null;
  created_at: string;
  leads: { id: string; full_name: string; phone: string | null } | null;
  properties: { id: string; title: string } | null;
};

const DEAL_COLUMNS =
  "id, status, deal_value, token_amount, token_date, agreement_date, registration_date, commission_pct, commission_amount, co_broker_name, co_broker_share_pct, commission_received, payment_status, notes, created_at, leads(id, full_name, phone), properties(id, title)";

const num = (v: unknown) => (v == null ? null : Number(v));

export async function listDeals(orgId: string) {
  const { data, error } = await supabase.from("deals").select(DEAL_COLUMNS).eq("org_id", orgId).order("created_at", { ascending: false }).limit(500);
  if (error) throw error;
  return ((data ?? []) as unknown as Deal[]).map((d) => ({
    ...d,
    deal_value: num(d.deal_value),
    token_amount: num(d.token_amount),
    commission_pct: num(d.commission_pct),
    commission_amount: num(d.commission_amount),
    co_broker_share_pct: num(d.co_broker_share_pct),
    commission_received: Number(d.commission_received)
  }));
}

/** Totals: value closed, the agency's commission, received and still due (cancelled deals left out). */
export function summarizeDeals(deals: Deal[]) {
  let value = 0;
  let earned = 0;
  let received = 0;
  const live = deals.filter((d) => d.status !== "cancelled");
  for (const d of live) {
    value += d.deal_value ?? 0;
    earned += commission(d).ours ?? 0;
    received += d.commission_received;
  }
  return { count: live.length, value, earned, received, due: Math.max(0, earned - received) };
}

/** Moves a deal to another stage and/or records commission received; payment status follows from it. */
export async function updateDeal(orgId: string, deal: Deal, changes: { status: string; commission_received: number }) {
  const today = new Date().toISOString().slice(0, 10);
  const { error } = await supabase
    .from("deals")
    .update({
      status: changes.status,
      commission_received: changes.commission_received,
      payment_status: paymentStatus(commission(deal).ours, changes.commission_received),
      ...(changes.status === "agreement_signed" && !deal.agreement_date ? { agreement_date: today } : {}),
      ...(changes.status === "registered" && !deal.registration_date ? { registration_date: today } : {})
    })
    .eq("id", deal.id)
    .eq("org_id", orgId);
  if (error) throw error;
}
