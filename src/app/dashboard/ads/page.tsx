import Link from "next/link";
import { redirect } from "next/navigation";
import { AdForm, WithdrawAd } from "@/components/ads/ad-forms";
import { CheckoutButton } from "@/components/billing/checkout-button";
import { adAudience, adHref, adState } from "@/lib/ads/format";
import { getAdTargets, getOrgAds, type Ad } from "@/lib/ads/queries";
import { getCatalog, rupees, type Product } from "@/lib/billing/queries";
import { paymentsConfigured } from "@/lib/billing/razorpay";
import { formatDate } from "@/lib/format";
import { getOrgProfile } from "@/lib/org";
import { getPortalCities } from "@/lib/portal";
import { getSession } from "@/lib/session";
import { portalUrl } from "@/lib/site";

export const metadata = { title: "Brix4 ads · Brix4" };

const span = (days: number) => (days % 7 ? `${days} days` : days === 7 ? "1 week" : `${days / 7} weeks`);

export default async function AdsPage() {
  const session = await getSession();
  if (!session.canSeeAllLeads) redirect("/dashboard");
  const orgId = session.org.orgId;
  const [ads, targets, { products }, cities, org] = await Promise.all([getOrgAds(orgId), getAdTargets(orgId), getCatalog(), getPortalCities(), getOrgProfile(orgId)]);
  const prices = products.filter((p) => p.kind === "ad" && p.active);
  const freeUsed = ads.some((a) => a.is_free && a.status !== "rejected");
  const enabled = paymentsConfigured();
  const durations = [
    ...(freeUsed || !prices.some((p) => p.code === "ad_week") ? [] : [{ value: "free", label: "1 week free", note: "Your first ad is on us" }]),
    ...prices.map((p) => ({ value: p.code, label: `${span(p.duration_days)}, ${rupees(p.price_paise)}`, note: "Pay after it's approved" }))
  ];

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Brix4 ads</h1>
        <p className="max-w-2xl text-sm text-[color:var(--muted-foreground)]">
          Show a listing, a project or your agency near the top when people search in a city on Brix4. It is marked Sponsored, and every
          enquiry from it comes to your Leads.
        </p>
      </div>

      {ads.length ? (
        <ul className="space-y-3">
          {ads.map((a) => (
            <AdRow key={a.id} ad={a} slug={org?.slug ?? null} prices={prices} enabled={enabled} />
          ))}
        </ul>
      ) : null}
      {ads.length && !enabled ? <p className="text-sm text-[color:var(--muted-foreground)]">Online payment isn&apos;t switched on yet.</p> : null}

      <section className="surface-panel space-y-4">
        <h2 className="font-semibold">New ad</h2>
        {durations.length ? (
          <AdForm
            listings={targets.listings.map((l) => ({ value: `property:${l.id}`, label: `${l.title}, ${l.city}`, city: l.city }))}
            projects={targets.projects.map((p) => ({ value: `project:${p.id}`, label: `${p.name}, ${p.city}`, city: p.city }))}
            agency={{ value: "agency", label: session.org.orgName, city: org?.city ?? "" }}
            cities={cities.map((c) => c.city)}
            durations={durations}
          />
        ) : (
          <p className="text-sm text-[color:var(--muted-foreground)]">Ads aren&apos;t on sale right now.</p>
        )}
      </section>
      <p className="text-xs text-[color:var(--muted-foreground)]">
        Ads are matched to the city and filters people search with, never to who they are. If a listing is sold, rented or hidden, its ad stops
        showing. A lead counts for the ad when the person contacts you within 7 days of tapping it.
      </p>
    </div>
  );
}

function AdRow({ ad: a, slug, prices, enabled }: { ad: Ad; slug: string | null; prices: Product[]; enabled: boolean }) {
  const s = adState(a);
  const started = !!a.starts_at;
  const again = a.status === "running" && a.live ? prices : [];
  const chosen = a.status === "approved" ? (prices.find((p) => p.code === a.product_code) ?? prices[0]) : undefined;
  return (
    <li className="surface-panel flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <p className="flex flex-wrap items-center gap-2">
          {a.target_kind === "agency" && !slug ? (
            <span className="font-semibold">{a.title}</span>
          ) : (
            <Link href={portalUrl(adHref({ ...a, slug }))} target="_blank" className="font-semibold hover:text-[color:var(--brand)]">
              {a.title}
            </Link>
          )}
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${s.tone}`}>{s.label}</span>
          {a.is_free ? <span className="text-xs text-[color:var(--muted-foreground)]">Free ad</span> : null}
        </p>
        <p className="text-sm text-[color:var(--muted-foreground)]">
          {adAudience(a)}
          {a.ends_at ? ` · ${formatDate(a.starts_at)} to ${formatDate(a.ends_at)}` : ""}
        </p>
        {a.staff_note ? <p className="text-sm text-rose-700 dark:text-rose-300">{a.staff_note}</p> : null}
        {a.status === "review" || a.status === "rejected" ? <WithdrawAd id={a.id} title={a.title} /> : null}
      </div>
      {started ? (
        <dl className="flex gap-6 text-center">
          {[
            ["Views", a.views],
            ["Taps", a.taps],
            ["Leads", a.leads]
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-[color:var(--muted-foreground)]">{k}</dt>
              <dd className="text-lg font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {chosen ? (
        <CheckoutButton product={chosen.code} propertyId={a.id} label={`Pay ${rupees(chosen.price_paise)} and start`} disabled={!enabled || !a.live} />
      ) : again.length ? (
        <div className="flex flex-wrap gap-2">
          {again.map((p) => (
            <CheckoutButton
              key={p.code}
              product={p.code}
              propertyId={a.id}
              label={`${s.ended ? "Run again" : "Add"} ${span(p.duration_days)}, ${rupees(p.price_paise)}`}
              className="btn-secondary"
              disabled={!enabled}
            />
          ))}
        </div>
      ) : null}
    </li>
  );
}
