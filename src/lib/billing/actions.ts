"use server";

import { revalidatePath } from "next/cache";
import { createOrder, orderProof, paymentsConfigured, publicKeyId } from "@/lib/billing/razorpay";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CheckoutStart =
  | { ok: true; keyId: string; orderId: string; amount: number; description: string; name: string; email: string | null }
  | { ok: false; error: string };

/**
 * Creates a Razorpay order for a plan, a featured week or an ad (`propertyId` is then the ad) and records it in the database.
 * The price always comes from the database, never the browser.
 */
export async function startCheckout(productCode: string, propertyId: string | null, ownerOrgId?: string): Promise<CheckoutStart> {
  if (!paymentsConfigured()) return { ok: false, error: "Online payment isn't switched on yet." };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { ok: false, error: "Sign in again." };
  // Agents pay for their active agency; private owners pass their owner account.
  const orgId = ownerOrgId && UUID.test(ownerOrgId) ? ownerOrgId : (await getSession()).org.orgId;
  if (propertyId !== null && !UUID.test(propertyId)) return { ok: false, error: "Pick a listing." };

  const { data: product } = await supabase
    .from("billing_products")
    .select("code, kind, label, price_paise, active")
    .eq("code", productCode)
    .maybeSingle();
  if (!product?.active) return { ok: false, error: "That option isn't available." };
  const property = product.kind === "plan" ? null : propertyId;

  let orderId: string;
  try {
    orderId = await createOrder(product.price_paise, `${product.code}-${Date.now()}`, {
      org_id: orgId,
      product: product.code,
      property_id: property ?? ""
    });
  } catch (e) {
    console.error("Razorpay order failed", e);
    return { ok: false, error: "Couldn't start the payment. Try again in a minute." };
  }
  const { error } = await supabase.rpc("record_payment_order", {
    p_razorpay_order_id: orderId,
    p_org: orgId,
    p_product: product.code,
    p_property: property,
    p_amount_paise: product.price_paise,
    p_sig: orderProof(orderId, orgId, product.code, property, product.price_paise)
  });
  if (error) return { ok: false, error: error.message };

  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", claims.claims.sub).maybeSingle();
  return {
    ok: true,
    keyId: publicKeyId(),
    orderId,
    amount: product.price_paise,
    description: product.label,
    name: profile?.full_name ?? "",
    email: (claims.claims.email as string | undefined) ?? null
  };
}

/** Called by the checkout window's success handler. The database checks Razorpay's signature. */
export async function confirmCheckout(orderId: string, paymentId: string, signature: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("confirm_payment", {
    p_razorpay_order_id: String(orderId),
    p_payment_id: String(paymentId),
    p_signature: String(signature)
  });
  revalidatePath("/dashboard", "layout");
  revalidatePath("/my-listings");
  if (error || data !== true) return { ok: false as const, error: "We couldn't confirm the payment yet. If money was taken, it will show here within a few minutes." };
  return { ok: true as const };
}

/** Spend one of the plan's featured credits on a live listing (7 days). */
export async function spendFeaturedCredit(propertyId: string) {
  if (!UUID.test(propertyId)) return { ok: false as const, error: "Pick a listing." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("use_featured_credit", { p_property: propertyId });
  revalidatePath("/dashboard", "layout");
  if (error) return { ok: false as const, error: error.message };
  return { ok: true as const };
}
