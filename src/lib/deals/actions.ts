"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseIndianAmount } from "@/lib/format";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { commission, DEAL_STATUSES, paymentStatus } from "./constants";

export type DealState = { ok?: boolean; error?: string; message?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const money = (fd: FormData, key: string) => (str(fd, key) ? parseIndianAmount(str(fd, key)) : null);
const pct = (fd: FormData, key: string) => {
  const n = Number.parseFloat(str(fd, key));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
};
const date = (fd: FormData, key: string) => (/^\d{4}-\d{2}-\d{2}$/.test(str(fd, key)) ? str(fd, key) : null);

function fields(fd: FormData) {
  const status = str(fd, "status");
  if (!DEAL_STATUSES.some((s) => s.value === status)) return { error: "Pick the deal stage." };
  const lead = str(fd, "lead_id");
  const property = str(fd, "property_id");
  if (!UUID.test(lead) && !UUID.test(property)) return { error: "Pick the buyer or the property." };
  const d = {
    status,
    lead_id: UUID.test(lead) ? lead : null,
    property_id: UUID.test(property) ? property : null,
    deal_value: money(fd, "deal_value"),
    token_amount: money(fd, "token_amount"),
    token_date: date(fd, "token_date"),
    agreement_date: date(fd, "agreement_date"),
    registration_date: date(fd, "registration_date"),
    commission_pct: pct(fd, "commission_pct"),
    commission_amount: money(fd, "commission_amount"),
    co_broker_name: str(fd, "co_broker_name") || null,
    co_broker_share_pct: pct(fd, "co_broker_share_pct"),
    commission_received: money(fd, "commission_received") ?? 0,
    notes: str(fd, "notes").slice(0, 2000) || null
  };
  return { deal: { ...d, payment_status: paymentStatus(commission(d).ours, d.commission_received) } };
}

/** A deal moves the lead to Won and the listing to Token received / Sold or Rented. Failures (no rights) are ignored. */
async function followOn(supabase: Awaited<ReturnType<typeof createClient>>, orgId: string, d: { status: string; lead_id: string | null; property_id: string | null }) {
  if (d.status === "cancelled") return;
  if (d.lead_id) await supabase.from("leads").update({ status: "won" }).eq("id", d.lead_id).eq("org_id", orgId).neq("status", "won");
  if (d.property_id) {
    const { data: p } = await supabase.from("properties").select("listing_kind, status").eq("id", d.property_id).maybeSingle();
    const done = p?.listing_kind === "rent" ? "rented" : "sold";
    const next = d.status === "registered" ? done : "token_received";
    if (p && p.status !== next && p.status !== done) await supabase.from("properties").update({ status: next }).eq("id", d.property_id).eq("org_id", orgId);
  }
}

function revalidate(id?: string, leadId?: string | null) {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/deals");
  if (id) revalidatePath(`/dashboard/deals/${id}`);
  if (leadId) revalidatePath(`/dashboard/leads/${leadId}`);
}

export async function createDeal(_prev: DealState, fd: FormData): Promise<DealState> {
  const session = await getSession();
  const parsed = fields(fd);
  if (!parsed.deal) return { error: parsed.error };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("deals")
    .insert({ ...parsed.deal, org_id: session.org.orgId })
    .select("id")
    .single();
  if (error) return { error: error.code === "42501" ? "You can record deals only on your own leads." : error.message };
  await followOn(supabase, session.org.orgId, parsed.deal);
  revalidate(data.id, parsed.deal.lead_id);
  redirect(`/dashboard/deals/${data.id}`);
}

export async function updateDeal(id: string, _prev: DealState, fd: FormData): Promise<DealState> {
  if (!UUID.test(id)) return { error: "Deal not found." };
  const session = await getSession();
  const parsed = fields(fd);
  if (!parsed.deal) return { error: parsed.error };
  const supabase = await createClient();
  const { data, error } = await supabase.from("deals").update(parsed.deal).eq("id", id).eq("org_id", session.org.orgId).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You can't edit this deal." };
  await followOn(supabase, session.org.orgId, parsed.deal);
  revalidate(id, parsed.deal.lead_id);
  return { ok: true, message: "Saved." };
}

export async function deleteDeal(id: string) {
  if (!UUID.test(id)) return;
  const session = await getSession();
  const supabase = await createClient();
  await supabase.from("deals").delete().eq("id", id).eq("org_id", session.org.orgId);
  revalidate();
  redirect("/dashboard/deals");
}
