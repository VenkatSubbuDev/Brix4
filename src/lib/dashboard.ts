import { startOfIstDay } from "@/lib/format";
import { OPEN_STATUSES } from "@/lib/leads/constants";
import { createClient } from "@/lib/supabase/server";

export type DashboardStats = {
  openLeads: number;
  newThisWeek: number;
  wonThisMonth: number;
  activeListings: number;
  websiteLeadsThisWeek: number;
};

/** Counts for the welcome strip. RLS already limits telecallers and field agents to their own leads. */
export async function getDashboardStats(orgId: string, onlyUserId?: string): Promise<DashboardStats> {
  const supabase = await createClient();
  const weekAgo = startOfIstDay(new Date(), -6).toISOString();
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  const monthStart = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 3600 * 1000).toISOString();

  const leads = () => {
    const q = supabase.from("leads").select("id", { count: "exact", head: true }).eq("org_id", orgId);
    return onlyUserId ? q.eq("assigned_to", onlyUserId) : q;
  };

  const [open, fresh, won, listings, website] = await Promise.all([
    leads().in("status", OPEN_STATUSES),
    leads().gte("created_at", weekAgo),
    leads().eq("status", "won").gte("updated_at", monthStart),
    supabase
      .from("properties")
      .select("id", { count: "exact", head: true })
      .eq("org_id", orgId)
      .in("status", ["available", "token_received", "under_negotiation"]),
    leads().eq("source", "website").gte("created_at", weekAgo)
  ]);

  return {
    openLeads: open.count ?? 0,
    newThisWeek: fresh.count ?? 0,
    wonThisMonth: won.count ?? 0,
    activeListings: listings.count ?? 0,
    websiteLeadsThisWeek: website.count ?? 0
  };
}
