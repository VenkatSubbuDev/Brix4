import { startOfIstDay } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
export { FEEDBACK, VISIT_TABS } from "./constants";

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

const COLUMNS =
  "id, scheduled_for, status, notes, feedback, feedback_reason, assigned_to, leads(id, full_name, phone), properties(id, title, locality)";

/** Upcoming: from today. Needs feedback: scheduled visits whose time has passed. Done: completed or no-show. */
export async function listVisits(orgId: string, tab: string, now: Date) {
  const supabase = await createClient();
  let q = supabase.from("visits").select(COLUMNS).eq("org_id", orgId);
  if (tab === "upcoming") q = q.eq("status", "scheduled").gte("scheduled_for", startOfIstDay(now).toISOString()).order("scheduled_for");
  else if (tab === "feedback") q = q.eq("status", "scheduled").lt("scheduled_for", now.toISOString()).order("scheduled_for", { ascending: false });
  else if (tab === "done") q = q.in("status", ["completed", "no_show"]).order("scheduled_for", { ascending: false });
  else q = q.order("scheduled_for", { ascending: false });
  const { data, error } = await q.limit(200);
  if (error) throw error;
  return (data ?? []) as unknown as Visit[];
}

export async function getLeadVisits(orgId: string, leadId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("visits")
    .select(COLUMNS)
    .eq("org_id", orgId)
    .eq("lead_id", leadId)
    .order("scheduled_for", { ascending: false })
    .limit(20);
  return (data ?? []) as unknown as Visit[];
}
