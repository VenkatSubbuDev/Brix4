import { createHmac } from "node:crypto";

// Server only: uses the Razorpay key secret. Never import this from a client component.

export function paymentsConfigured() {
  return !!process.env.RAZORPAY_KEY_ID && !!process.env.RAZORPAY_KEY_SECRET;
}

export function publicKeyId() {
  return process.env.RAZORPAY_KEY_ID ?? "";
}

/** Creates a Razorpay order. Amount in paise. */
export async function createOrder(amountPaise: number, receipt: string, notes: Record<string, string>) {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt: receipt.slice(0, 40), notes }),
    cache: "no-store"
  });
  const body = (await res.json().catch(() => null)) as { id?: string; error?: { description?: string } } | null;
  if (!res.ok || !body?.id) throw new Error(body?.error?.description ?? `Razorpay error ${res.status}`);
  return body.id;
}

/** Proof for the database that this server created the order (same format record_payment_order checks). */
export function orderProof(orderId: string, orgId: string, product: string, propertyId: string | null, amountPaise: number) {
  return createHmac("sha256", process.env.RAZORPAY_KEY_SECRET ?? "")
    .update([orderId, orgId, product, propertyId ?? "", String(amountPaise)].join("|"))
    .digest("hex");
}
