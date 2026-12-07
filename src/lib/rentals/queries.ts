import { createClient } from "@/lib/supabase/server";

export type Rental = {
  id: string;
  property_id: string | null;
  lead_id: string | null;
  tenant_name: string;
  tenant_phone: string | null;
  landlord_name: string | null;
  landlord_phone: string | null;
  monthly_rent: number;
  deposit: number | null;
  maintenance: number | null;
  rent_due_day: number | null;
  start_date: string;
  end_date: string;
  commission_amount: number | null;
  commission_received: boolean;
  status: "active" | "renewed" | "ended";
  notes: string | null;
  created_by: string | null;
  properties: { id: string; title: string; locality: string | null } | null;
};

const COLUMNS =
  "id, property_id, lead_id, tenant_name, tenant_phone, landlord_name, landlord_phone, monthly_rent, deposit, maintenance, rent_due_day, start_date, end_date, commission_amount, commission_received, status, notes, created_by, properties(id, title, locality)";

const num = (r: Rental): Rental => ({
  ...r,
  monthly_rent: Number(r.monthly_rent),
  deposit: r.deposit == null ? null : Number(r.deposit),
  maintenance: r.maintenance == null ? null : Number(r.maintenance),
  commission_amount: r.commission_amount == null ? null : Number(r.commission_amount)
});

export async function listRentals(orgId: string, tab: "active" | "past") {
  const supabase = await createClient();
  let q = supabase.from("rentals").select(COLUMNS).eq("org_id", orgId);
  q = tab === "active" ? q.eq("status", "active").order("end_date") : q.neq("status", "active").order("end_date", { ascending: false });
  const { data, error } = await q.limit(500);
  if (error) throw error;
  return ((data ?? []) as unknown as Rental[]).map(num);
}

export async function getRental(orgId: string, id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("rentals").select(COLUMNS).eq("org_id", orgId).eq("id", id).maybeSingle();
  return data ? num(data as unknown as Rental) : null;
}

/** Whole days from today (India) to a YYYY-MM-DD date. */
export function daysUntil(date: string, now = new Date()) {
  const today = new Date(now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  return Math.round((new Date(date).getTime() - today.getTime()) / 86400000);
}
