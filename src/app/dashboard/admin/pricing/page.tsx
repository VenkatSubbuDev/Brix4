import { PLANS } from "@/lib/admin-constants";
import { updatePlanLimits, updateProduct } from "@/lib/admin-actions";
import { getCatalog } from "@/lib/billing/queries";
import { paymentsConfigured } from "@/lib/billing/razorpay";

export default async function AdminPricingPage() {
  const { products, limits } = await getCatalog();
  const planLabel = (p: string) => PLANS.find((x) => x.value === p)?.label ?? p;

  return (
    <div className="space-y-6">
      <p className="text-sm text-[color:var(--muted-foreground)]">
        Online payment is {paymentsConfigured() ? <b className="text-emerald-700 dark:text-emerald-300">on</b> : <b>off</b>} (Razorpay keys in Vercel and Vault).
        Changes apply to new payments right away; agencies keep what they already paid for.
      </p>

      <section className="surface-panel space-y-3">
        <h2 className="font-semibold">Prices</h2>
        <div className="divide-y divide-[color:var(--border)]">
          {products.map((p) => (
            <form key={p.code} action={updateProduct} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <input type="hidden" name="code" value={p.code} />
              <span className="min-w-56 font-medium">
                {p.label}
                <span className="block text-xs font-normal text-[color:var(--muted-foreground)]">{p.duration_days} days</span>
              </span>
              <label className="flex items-center gap-1">
                ₹
                <input name="price" type="number" min={1} step="1" defaultValue={p.price_paise / 100} className="input-field w-28" aria-label={`${p.label} price in rupees`} />
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" name="active" defaultChecked={p.active} /> On sale
              </label>
              <button type="submit" className="btn-secondary py-1 text-sm">
                Save
              </button>
            </form>
          ))}
        </div>
      </section>

      <section className="surface-panel space-y-3">
        <div>
          <h2 className="font-semibold">Plan limits</h2>
          <p className="text-xs text-[color:var(--muted-foreground)]">Live listings on brix4.com (blank = unlimited) and free featured weeks per month paid. Private owners always get 3.</p>
        </div>
        <div className="divide-y divide-[color:var(--border)]">
          {limits
            .sort((a, b) => PLANS.findIndex((x) => x.value === a.plan) - PLANS.findIndex((x) => x.value === b.plan))
            .map((l) => (
              <form key={l.plan} action={updatePlanLimits} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                <input type="hidden" name="plan" value={l.plan} />
                <span className="min-w-32 font-medium">{planLabel(l.plan)}</span>
                <label className="flex items-center gap-1.5">
                  Listings
                  <input name="public_listings" type="number" min={0} defaultValue={l.public_listings ?? ""} placeholder="Unlimited" className="input-field w-28" />
                </label>
                <label className="flex items-center gap-1.5">
                  Featured weeks
                  <input name="featured_credits" type="number" min={0} defaultValue={l.featured_credits} className="input-field w-20" />
                </label>
                <button type="submit" className="btn-secondary py-1 text-sm">
                  Save
                </button>
              </form>
            ))}
        </div>
      </section>
    </div>
  );
}
