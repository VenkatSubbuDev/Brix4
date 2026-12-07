import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckoutButton } from "@/components/billing/checkout-button";
import { PLANS, SUBSCRIPTION_STATUSES } from "@/lib/admin-constants";
import { getBilling, getCatalog, getPayments, rupees } from "@/lib/billing/queries";
import { paymentsConfigured } from "@/lib/billing/razorpay";
import { getSession } from "@/lib/session";

const PLAN_NOTES: Record<string, string> = {
  basic: "For a small team getting started on Brix4.",
  pro: "For busy agencies with many listings.",
  enterprise: "Unlimited listings and the most featured weeks."
};

const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export default async function BillingPage() {
  const session = await getSession();
  if (!session.canSeeAllLeads) redirect("/dashboard");
  const isOwner = session.org.role === "owner";
  const [billing, { products, limits }, payments] = await Promise.all([
    getBilling(session.org.orgId),
    getCatalog(),
    getPayments(session.org.orgId)
  ]);
  if (!billing) throw new Error("Agency not found.");
  const enabled = paymentsConfigured();
  const planLabel = (p: string) => PLANS.find((x) => x.value === p)?.label ?? p;
  const status = SUBSCRIPTION_STATUSES.find((s) => s.value === billing.subscription_status);
  const limitFor = (plan: string) => limits.find((l) => l.plan === plan);
  const featured = products.find((p) => p.kind === "featured" && p.active);
  const productLabel = (code: string) => products.find((p) => p.code === code)?.label ?? code;
  const listingText = (n: number | null | undefined) => (n == null ? "Unlimited live listings" : `${n} live listings on Brix4`);

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Plan &amp; billing</h1>

      <section className="surface-panel grid gap-4 sm:grid-cols-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-[color:var(--muted-foreground)]">Your plan</p>
          <p className="mt-1 flex items-center gap-2 text-lg font-semibold">
            {planLabel(billing.plan)}
            {status ? <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${status.tone}`}>{status.label}</span> : null}
          </p>
          {billing.plan_ends_at ? (
            <p className="text-sm text-[color:var(--muted-foreground)]">Paid until {date(billing.plan_ends_at)}</p>
          ) : (
            <p className="text-sm text-[color:var(--muted-foreground)]">Free plan</p>
          )}
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-[color:var(--muted-foreground)]">Live listings</p>
          <p className="mt-1 text-lg font-semibold">
            {billing.live_listings}
            <span className="text-sm font-normal text-[color:var(--muted-foreground)]"> of {billing.listing_limit ?? "unlimited"}</span>
          </p>
          <p className="text-sm text-[color:var(--muted-foreground)]">Listings shown on brix4.com</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-[color:var(--muted-foreground)]">Featured weeks left</p>
          <p className="mt-1 text-lg font-semibold">{billing.featured_credits}</p>
          <p className="text-sm text-[color:var(--muted-foreground)]">
            Use them on a listing&apos;s page in{" "}
            <Link href="/dashboard/properties" className="text-[color:var(--brand)] hover:underline">
              Properties
            </Link>
          </p>
        </div>
      </section>

      {!enabled ? (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          Online payment isn&apos;t switched on yet. To change your plan now, contact Brix4 support.
        </p>
      ) : !isOwner ? (
        <p className="text-sm text-[color:var(--muted-foreground)]">Only the agency owner can change the plan.</p>
      ) : null}

      <section className="grid gap-4 md:grid-cols-3">
        {(["basic", "pro", "enterprise"] as const).map((plan) => {
          const monthly = products.find((p) => p.kind === "plan" && p.plan === plan && p.active && p.duration_days < 60);
          const yearly = products.find((p) => p.kind === "plan" && p.plan === plan && p.active && p.duration_days >= 300);
          const limit = limitFor(plan);
          const current = billing.plan === plan;
          return (
            <div key={plan} className={`surface-panel flex flex-col gap-3 ${current ? "ring-2 ring-[color:var(--brand)]" : ""}`}>
              <div>
                <h2 className="flex items-center justify-between font-semibold">
                  {planLabel(plan)}
                  {current ? <span className="text-xs font-medium text-[color:var(--brand)]">Current</span> : null}
                </h2>
                <p className="text-sm text-[color:var(--muted-foreground)]">{PLAN_NOTES[plan]}</p>
              </div>
              {monthly ? (
                <p>
                  <span className="text-2xl font-semibold">{rupees(monthly.price_paise)}</span>
                  <span className="text-sm text-[color:var(--muted-foreground)]"> / month</span>
                </p>
              ) : null}
              <ul className="space-y-1 text-sm">
                <li>{listingText(limit?.public_listings)}</li>
                <li>{limit?.featured_credits ?? 0} featured weeks a month</li>
                <li>All CRM features and the Android app</li>
              </ul>
              <div className="mt-auto space-y-2">
                {monthly ? (
                  <CheckoutButton product={monthly.code} label={current ? "Add a month" : `Pay ${rupees(monthly.price_paise)} for a month`} disabled={!enabled || !isOwner} className="btn-primary w-full" />
                ) : null}
                {yearly ? (
                  <CheckoutButton product={yearly.code} label={`Pay ${rupees(yearly.price_paise)} for a year`} disabled={!enabled || !isOwner} className="btn-secondary w-full" />
                ) : null}
              </div>
            </div>
          );
        })}
      </section>
      <p className="text-xs text-[color:var(--muted-foreground)]">
        Paying again adds time to the same plan; switching plans starts the new plan today. When a paid plan ends,
        your agency moves to the free plan after 3 days; listings over the free limit stay live but you can&apos;t add more.
        {featured ? ` A featured week on its own costs ${rupees(featured.price_paise)}.` : ""}
      </p>

      <section className="surface-panel space-y-3">
        <h2 className="font-semibold">Payments</h2>
        {payments.filter((p) => p.status === "paid").length === 0 ? (
          <p className="text-sm text-[color:var(--muted-foreground)]">No payments yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-[color:var(--muted-foreground)]">
              <tr>
                <th className="py-1 font-medium">Date</th>
                <th className="py-1 font-medium">For</th>
                <th className="py-1 text-right font-medium">Amount</th>
                <th className="py-1 pl-3 font-medium">Payment ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--border)]">
              {payments
                .filter((p) => p.status === "paid")
                .map((p) => (
                  <tr key={p.id}>
                    <td className="py-1.5">{date(p.paid_at ?? p.created_at)}</td>
                    <td className="py-1.5">{productLabel(p.product_code)}</td>
                    <td className="py-1.5 text-right tabular-nums">{rupees(p.amount_paise)}</td>
                    <td className="py-1.5 pl-3 font-mono text-xs text-[color:var(--muted-foreground)]">{p.razorpay_payment_id}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
