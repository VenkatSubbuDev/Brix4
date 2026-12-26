import { createClient } from "@/lib/supabase/server";

export type Product = {
  code: string;
  kind: "plan" | "featured" | "ad";
  plan: "basic" | "pro" | "enterprise" | null;
  label: string;
  price_paise: number;
  duration_days: number;
  active: boolean;
  sort: number;
};
export type PlanLimit = { plan: string; public_listings: number | null; featured_credits: number };
export type Billing = {
  plan: string;
  subscription_status: string | null;
  plan_ends_at: string | null;
  featured_credits: number;
  live_listings: number;
  listing_limit: number | null;
};
export type Payment = {
  id: string;
  product_code: string;
  amount_paise: number;
  status: "created" | "paid";
  created_at: string;
  paid_at: string | null;
  razorpay_payment_id: string | null;
};

/** Prices and plan limits (Brix4 staff edit these in admin). */
export async function getCatalog() {
  const supabase = await createClient();
  const [{ data: products }, { data: limits }] = await Promise.all([
    supabase.from("billing_products").select("*").order("sort"),
    supabase.from("plan_limits").select("*")
  ]);
  return { products: (products ?? []) as Product[], limits: (limits ?? []) as PlanLimit[] };
}

export async function getBilling(orgId: string): Promise<Billing | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("org_billing", { p_org: orgId });
  const row = (data as Billing[] | null)?.[0];
  return row ? { ...row, live_listings: Number(row.live_listings) } : null;
}

export async function getPayments(orgId: string): Promise<Payment[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("payment_orders")
    .select("id, product_code, amount_paise, status, created_at, paid_at, razorpay_payment_id")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false })
    .limit(50);
  return (data ?? []) as Payment[];
}

export function rupees(paise: number) {
  return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}
