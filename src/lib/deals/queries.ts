import { createClient } from "@/lib/supabase/server";
import { commission } from "./constants";

export type Deal = {
  id: string;
  lead_id: string | null;
  property_id: string | null;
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

const COLUMNS =
  "id, lead_id, property_id, status, deal_value, token_amount, token_date, agreement_date, registration_date, commission_pct, commission_amount, co_broker_name, co_broker_share_pct, commission_received, payment_status, notes, created_at, leads(id, full_name, phone), properties(id, title)";

const toNumbers = (d: Deal): Deal => ({
  ...d,
  deal_value: d.deal_value == null ? null : Number(d.deal_value),
  token_amount: d.token_amount == null ? null : Number(d.token_amount),
  commission_pct: d.commission_pct == null ? null : Number(d.commission_pct),
  commission_amount: d.commission_amount == null ? null : Number(d.commission_amount),
  co_broker_share_pct: d.co_broker_share_pct == null ? null : Number(d.co_broker_share_pct),
  commission_received: Number(d.commission_received)
});

/** Deals the user can see (telecallers: only on their own leads). */
export async function listDeals(orgId: string, filter?: { status?: string; leadId?: string }) {
  const supabase = await createClient();
  let q = supabase.from("deals").select(COLUMNS).eq("org_id", orgId).order("created_at", { ascending: false }).limit(500);
  if (filter?.status) q = q.eq("status", filter.status);
  if (filter?.leadId) q = q.eq("lead_id", filter.leadId);
  const { data, error } = await q;
  if (error) throw error;
  return ((data ?? []) as unknown as Deal[]).map(toNumbers);
}

export async function getDeal(orgId: string, id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("deals").select(COLUMNS).eq("org_id", orgId).eq("id", id).maybeSingle();
  return data ? toNumbers(data as unknown as Deal) : null;
}

/** Totals for the deals page: value closed, commission earned (agency's share), received and still due. */
export function summarize(deals: Deal[]) {
  const live = deals.filter((d) => d.status !== "cancelled");
  let value = 0;
  let earned = 0;
  let received = 0;
  for (const d of live) {
    value += d.deal_value ?? 0;
    earned += commission(d).ours ?? 0;
    received += d.commission_received;
  }
  return { count: live.length, value, earned, received, due: Math.max(0, earned - received) };
}

/** Leads for the deal form picker, most recent first. */
export async function getLeadOptions(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("leads").select("id, full_name, phone").eq("org_id", orgId).order("updated_at", { ascending: false }).limit(500);
  return (data ?? []) as { id: string; full_name: string; phone: string | null }[];
}
