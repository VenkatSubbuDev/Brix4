import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type MemberStats = {
  user_id: string;
  full_name: string | null;
  email: string | null;
  role: string;
  joined_at: string;
  last_seen_at: string | null;
  last_city: string | null;
  open_leads: number;
  overdue: number;
  due_today: number;
  calls: number;
  connected_calls: number;
  whatsapps: number;
  visits_done: number;
  won: number;
  leads_added: number;
};

export type Invite = { id: string; email: string; role: string; token: string; created_at: string };

export const PERIODS = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" }
] as const;

/** Per-member work for owners and managers (database function team_performance). */
export async function getTeamPerformance(orgId: string, days: number, now: number): Promise<MemberStats[]> {
  const supabase = await createClient();
  const since = new Date(now - days * 24 * 3600 * 1000).toISOString();
  const { data, error } = await supabase.rpc("team_performance", { p_org: orgId, p_since: since });
  if (error) throw error;
  return ((data ?? []) as MemberStats[]).map((m) => ({
    ...m,
    open_leads: Number(m.open_leads),
    overdue: Number(m.overdue),
    due_today: Number(m.due_today),
    calls: Number(m.calls),
    connected_calls: Number(m.connected_calls),
    whatsapps: Number(m.whatsapps),
    visits_done: Number(m.visits_done),
    won: Number(m.won),
    leads_added: Number(m.leads_added)
  }));
}

export const getOpenInvites = cache(async (orgId: string): Promise<Invite[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("org_invites")
    .select("id, email, role, token, created_at")
    .eq("org_id", orgId)
    .is("accepted_at", null)
    .order("created_at", { ascending: false });
  return (data ?? []) as Invite[];
});

/** Open leads nobody is assigned to. */
export async function countUnassignedLeads(orgId: string) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("leads")
    .select("id", { count: "exact", head: true })
    .eq("org_id", orgId)
    .is("assigned_to", null)
    .not("status", "in", "(won,lost)");
  return count ?? 0;
}
