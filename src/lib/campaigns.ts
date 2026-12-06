import { createClient } from "@/lib/supabase/server";

export { CAMPAIGN_SOURCES } from "@/lib/campaign-sources";

export type Campaign = {
  id: string;
  title: string;
  source: string | null;
  budget: number | null;
  started_on: string;
  ended_on: string | null;
  notes: string | null;
  leads: number;
  won: number;
};

/** The agency's campaigns with leads and wins from each campaign's source while it ran. */
export async function getCampaigns(orgId: string): Promise<Campaign[]> {
  const supabase = await createClient();
  const [{ data: rows, error }, { data: results }] = await Promise.all([
    supabase.from("campaigns").select("id, title, source, budget, started_on, ended_on, notes").eq("org_id", orgId).order("started_on", { ascending: false }),
    supabase.rpc("campaign_results", { p_org: orgId })
  ]);
  if (error) throw error;
  const byId = new Map(((results ?? []) as { id: string; leads: number; won: number }[]).map((r) => [r.id, r]));
  return (rows ?? []).map((c) => ({
    ...c,
    budget: c.budget == null ? null : Number(c.budget),
    leads: Number(byId.get(c.id)?.leads ?? 0),
    won: Number(byId.get(c.id)?.won ?? 0)
  }));
}
