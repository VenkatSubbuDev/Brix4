import Link from "next/link";
import { ReviewAd } from "@/components/ads/ad-forms";
import { adAudience, adHref, adState } from "@/lib/ads/format";
import { getAllAds, type AdminAd } from "@/lib/ads/queries";
import { getCatalog, rupees } from "@/lib/billing/queries";
import { formatDate } from "@/lib/format";
import { portalUrl } from "@/lib/site";

export const metadata = { title: "Ads · Admin · Brix4" };

export default async function AdminAdsPage() {
  const [ads, { products }] = await Promise.all([getAllAds(), getCatalog()]);
  const waiting = ads.filter((a) => a.status === "review");
  const rest = ads.filter((a) => a.status !== "review");
  const length = (code: string) => `${products.find((p) => p.code === code)?.duration_days ?? "?"} days`;

  return (
    <div className="space-y-6">
      <p className="text-sm text-[color:var(--muted-foreground)]">
        Open each ad and check that the photos, price and business are real. A free ad starts when you approve it; a paid one starts when the
        business pays. Prices are in{" "}
        <Link href="/dashboard/admin/pricing" className="font-medium text-[color:var(--brand)]">
          Prices and plans
        </Link>
        .
      </p>
      <section className="space-y-3">
        <h2 className="font-semibold">Waiting for you ({waiting.length})</h2>
        {waiting.length ? (
          <ul className="space-y-3">
            {waiting.map((a) => (
              <Row key={a.id} ad={a} detail={a.is_free ? `Free, ${length(a.product_code)}` : length(a.product_code)}>
                <ReviewAd id={a.id} title={a.title} stage="review" />
              </Row>
            ))}
          </ul>
        ) : (
          <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">Nothing to check.</p>
        )}
      </section>
      {rest.length ? (
        <section className="space-y-3">
          <h2 className="font-semibold">All ads</h2>
          <ul className="space-y-3">
            {rest.map((a) => (
              <Row
                key={a.id}
                ad={a}
                detail={[
                  a.ends_at ? `${formatDate(a.starts_at)} to ${formatDate(a.ends_at)}` : null,
                  a.starts_at ? `${a.views} views, ${a.taps} taps, ${a.leads} leads` : null,
                  a.is_free && !a.paid_paise ? "Free" : a.paid_paise ? `${rupees(a.paid_paise)} paid` : null
                ]
                  .filter(Boolean)
                  .join(" · ")}
              >
                {a.status === "stopped" && a.paid_paise ? (
                  <p className="text-xs text-[color:var(--muted-foreground)]">If money is due back, refund it in Razorpay.</p>
                ) : a.status === "approved" || (a.status === "running" && !adState(a).ended) ? (
                  <ReviewAd id={a.id} title={a.title} stage="on" />
                ) : null}
              </Row>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Row({ ad: a, detail, children }: { ad: AdminAd; detail: string; children: React.ReactNode }) {
  const s = adState(a);
  return (
    <li className="surface-panel flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2">
          {a.target_kind === "agency" && !a.slug ? (
            <span className="font-semibold">{a.title}</span>
          ) : (
            <Link href={portalUrl(adHref(a))} target="_blank" className="font-semibold hover:text-[color:var(--brand)]">
              {a.title}
            </Link>
          )}
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${s.tone}`}>{s.label}</span>
          {a.status === "review" && !a.live ? <span className="text-xs text-rose-600">Not on Brix4 any more</span> : null}
        </p>
        <p className="text-sm text-[color:var(--muted-foreground)]">
          {[a.org_name, adAudience(a), detail].filter(Boolean).join(" · ")}
        </p>
        {a.staff_note ? <p className="text-sm">{a.staff_note}</p> : null}
      </div>
      {children}
    </li>
  );
}
