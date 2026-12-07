"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { confirmCheckout, spendFeaturedCredit, startCheckout } from "@/lib/billing/actions";

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayInstance = { open: () => void; on: (event: string, cb: (r: { error?: { description?: string } }) => void) => void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let loading: Promise<void> | null = null;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error("Couldn't load Razorpay. Check your connection."));
    };
    document.body.appendChild(s);
  });
  return loading;
}

/** Pays for a plan or a featured week with Razorpay Checkout (UPI, cards, netbanking). */
export function CheckoutButton({
  product,
  propertyId = null,
  ownerOrgId,
  label,
  className = "btn-primary",
  disabled
}: {
  product: string;
  propertyId?: string | null;
  ownerOrgId?: string;
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function pay() {
    setMessage(null);
    startTransition(async () => {
      try {
        const [order] = await Promise.all([startCheckout(product, propertyId, ownerOrgId), loadCheckout()]);
        if (!order.ok) return setMessage({ ok: false, text: order.error });
        const rzp = new window.Razorpay!({
          key: order.keyId,
          order_id: order.orderId,
          amount: order.amount,
          currency: "INR",
          name: "Brix4",
          description: order.description,
          prefill: { name: order.name, email: order.email ?? undefined },
          theme: { color: "#1d3a8a" },
          handler: async (r: RazorpayResponse) => {
            const done = await confirmCheckout(r.razorpay_order_id, r.razorpay_payment_id, r.razorpay_signature);
            setMessage(done.ok ? { ok: true, text: "Payment received. Thank you!" } : { ok: false, text: done.error });
            router.refresh();
          }
        });
        rzp.on("payment.failed", (r) => setMessage({ ok: false, text: r.error?.description ?? "Payment failed. No money was taken." }));
        rzp.open();
      } catch (e) {
        setMessage({ ok: false, text: e instanceof Error ? e.message : "Something went wrong." });
      }
    });
  }

  return (
    <div className="space-y-1">
      <button type="button" className={className} onClick={pay} disabled={disabled || pending}>
        {pending ? "Opening…" : label}
      </button>
      {message ? (
        <p role="status" className={`text-xs ${message.ok ? "text-emerald-700" : "text-rose-600"}`}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}

/** Spends a free featured week from the plan. */
export function UseCreditButton({ propertyId, credits }: { propertyId: string; credits: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-1">
      <button
        type="button"
        className="btn-secondary"
        disabled={pending || credits < 1}
        onClick={() =>
          startTransition(async () => {
            const r = await spendFeaturedCredit(propertyId);
            setError(r.ok ? null : r.error);
            router.refresh();
          })
        }
      >
        {pending ? "Featuring…" : `Use a free week (${credits} left)`}
      </button>
      {error ? <p className="text-xs text-rose-600">{error}</p> : null}
    </div>
  );
}
