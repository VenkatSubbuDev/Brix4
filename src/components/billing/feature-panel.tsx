import { CheckoutButton, UseCreditButton } from "@/components/billing/checkout-button";
import { rupees, type Product } from "@/lib/billing/queries";

/** "Feature this listing": shows it first in brix4.com search for 7 days, from a plan credit or a one-off payment. */
export function FeaturePanel({
  propertyId,
  live,
  featuredUntil,
  credits,
  product,
  paymentsOn,
  ownerOrgId
}: {
  propertyId: string;
  live: boolean;
  featuredUntil: string | null;
  credits: number;
  product: Product | undefined;
  paymentsOn: boolean;
  ownerOrgId?: string;
}) {
  const until = featuredUntil && new Date(featuredUntil) > new Date() ? new Date(featuredUntil) : null;
  return (
    <section className="surface-panel space-y-2">
      <h2 className="flex items-center gap-1.5 font-semibold">Featured listing</h2>
      <p className="text-sm text-[color:var(--muted-foreground)]">
        {until
          ? `Shown first in brix4.com search until ${until.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}. Add more weeks any time.`
          : "Show this listing first in brix4.com search for 7 days."}
      </p>
      {!live ? (
        <p className="text-sm text-[color:var(--muted-foreground)]">Show it on Brix4 (and mark it available) to feature it.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {credits > 0 ? <UseCreditButton propertyId={propertyId} credits={credits} /> : null}
          {product ? (
            <CheckoutButton
              product={product.code}
              propertyId={propertyId}
              ownerOrgId={ownerOrgId}
              label={`Pay ${rupees(product.price_paise)} for 7 days`}
              className={credits > 0 ? "btn-secondary" : "btn-primary"}
              disabled={!paymentsOn}
            />
          ) : null}
        </div>
      )}
      {live && !paymentsOn ? <p className="text-xs text-[color:var(--muted-foreground)]">Online payment isn&apos;t switched on yet.</p> : null}
    </section>
  );
}
