import Link from "next/link";
import { ChevronRight, Star } from "lucide-react";
import { formatINR } from "@/lib/format";
import { filtersToQuery, placeSlug, type LocalityReview, type LocalityReviewSummary, type LocalityStats, type PortalListing, type TrendPoint } from "@/lib/portal";
import { portalUrl } from "@/lib/site";
import { JsonLd } from "@/components/json-ld";
import { ListingCard } from "./listing-card";
import { LocalityReviewForm } from "./locality-reviews";
import { PortalFooter } from "./portal-footer";
import { PriceTrend } from "./price-trend";

type Crumb = { name: string; href: string };

/** Shared layout for /in/[city] and /in/[city]/[locality]. */
export function PlacePage({
  title,
  crumbs,
  city,
  locality,
  stats,
  listings,
  total,
  localities,
  trend,
  reviews,
  projects,
  intro,
  faqs,
  nearby
}: {
  title: string;
  crumbs: Crumb[];
  city: string;
  locality?: string;
  stats: { for_sale: number; for_rent: number; sale_price_per_sqft: number | null; median_rent: number | null };
  listings: PortalListing[];
  total: number;
  localities?: LocalityStats[];
  trend: TrendPoint[];
  reviews?: { reviews: LocalityReview[]; summary: LocalityReviewSummary | null };
  projects?: React.ReactNode;
  intro?: string;
  faqs?: { q: string; a: string }[];
  /** Links to related place pages (nearby localities, other cities). */
  nearby?: { title: string; links: { name: string; href: string }[] };
}) {
  const explore = (kind?: "sale" | "rent") => `/explore${filtersToQuery({ city, locality: locality ?? null, kind: kind ?? null })}`;
  const jsonLd: object[] = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: portalUrl(c.href) }))
    }
  ];
  if (listings.length)
    jsonLd.push({
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: title,
      numberOfItems: total,
      itemListElement: listings.map((l, i) => ({ "@type": "ListItem", position: i + 1, url: portalUrl(`/property/${l.id}`), name: l.title }))
    });
  if (faqs?.length)
    jsonLd.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } }))
    });
  const tiles: [string, string | null, string][] = [
    ["Homes for sale", stats.for_sale ? String(stats.for_sale) : "0", explore("sale")],
    ["Homes for rent", stats.for_rent ? String(stats.for_rent) : "0", explore("rent")],
    ["Typical sale price", stats.sale_price_per_sqft ? `${formatINR(stats.sale_price_per_sqft)}/sq ft` : null, explore("sale")],
    ["Typical rent", stats.median_rent ? `${formatINR(stats.median_rent)}/mo` : null, explore("rent")]
  ];

  return (
    <main>
      <JsonLd data={jsonLd} />
      <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <div className="space-y-2">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs text-[color:var(--muted-foreground)]">
            {crumbs.map((c, i) => (
              <span key={c.href} className="inline-flex items-center gap-1">
                {i ? <ChevronRight className="h-3 w-3" /> : null}
                {i < crumbs.length - 1 ? (
                  <Link href={c.href} className="hover:underline">
                    {c.name}
                  </Link>
                ) : (
                  <span>{c.name}</span>
                )}
              </span>
            ))}
          </nav>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">{title}</h1>
          {intro ? <p className="max-w-3xl text-sm text-[color:var(--muted-foreground)]">{intro}</p> : null}
        </div>

        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map(([label, value, href]) => (
            <Link key={label} href={href} className="surface-panel block hover:border-[color:var(--brand)]">
              <dt className="text-xs text-[color:var(--muted-foreground)]">{label}</dt>
              <dd className="mt-1 text-xl font-semibold">{value ?? "—"}</dd>
            </Link>
          ))}
        </dl>
        <p className="-mt-5 text-xs text-[color:var(--muted-foreground)]">Typical = middle value of homes listed on Brix4 right now. Not a valuation.</p>

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-heading text-xl font-semibold">Latest homes</h2>
            <Link href={explore()} className="text-sm font-semibold text-[color:var(--brand)]">
              See all {total} →
            </Link>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </ul>
        </section>

        <PriceTrend points={trend} />

        {projects}

        {reviews && locality ? (
          <section className="grid gap-6 lg:grid-cols-[1fr_380px]">
            <div className="space-y-3">
              <h2 className="font-heading text-xl font-semibold">What people say about {locality}</h2>
              {reviews.summary ? (
                <dl className="surface-panel grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  {(
                    [
                      ["Overall", reviews.summary.avg],
                      ["Getting around", reviews.summary.connectivity],
                      ["Safety", reviews.summary.safety],
                      ["Shops, schools, hospitals", reviews.summary.amenities]
                    ] as [string, number | null][]
                  ).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-xs text-[color:var(--muted-foreground)]">{k}</dt>
                      <dd className="inline-flex items-center gap-1 font-semibold">
                        {v ?? "—"} {v ? <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> : null}
                      </dd>
                    </div>
                  ))}
                  <p className="col-span-full text-xs text-[color:var(--muted-foreground)]">
                    From {reviews.summary.total} review{reviews.summary.total === 1 ? "" : "s"}
                  </p>
                </dl>
              ) : null}
              {reviews.reviews.length ? (
                <ul className="space-y-3">
                  {reviews.reviews.map((r, i) => (
                    <li key={i} className="surface-panel space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">
                          {r.reviewer}
                          {r.lives_here ? <span className="ml-2 text-xs font-normal text-[color:var(--muted-foreground)]">Lives or works here</span> : null}
                        </span>
                        <span className="inline-flex items-center gap-1 text-sm">
                          {r.rating} <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        </span>
                      </div>
                      {r.comment ? <p className="whitespace-pre-line text-sm">{r.comment}</p> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[color:var(--muted-foreground)]">No reviews yet. Know the area? Be the first to rate it.</p>
              )}
            </div>
            <LocalityReviewForm city={city} locality={locality} path={crumbs[crumbs.length - 1].href} />
          </section>
        ) : null}

        {localities?.length ? (
          <section className="space-y-3">
            <h2 className="font-heading text-xl font-semibold">Localities in {city}</h2>
            <div className="surface-panel overflow-x-auto p-0">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-[color:var(--border)] text-xs text-[color:var(--muted-foreground)]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Locality</th>
                    <th className="px-4 py-2.5 text-right font-medium">For sale</th>
                    <th className="px-4 py-2.5 text-right font-medium">For rent</th>
                    <th className="px-4 py-2.5 text-right font-medium">Typical price</th>
                    <th className="px-4 py-2.5 text-right font-medium">Typical rent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[color:var(--border)]">
                  {localities.map((l) => (
                    <tr key={l.locality}>
                      <td className="px-4 py-2.5">
                        <Link href={`/in/${placeSlug(city)}/${placeSlug(l.locality)}`} className="font-medium text-[color:var(--brand)] hover:underline">
                          {l.locality}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-right">{l.for_sale}</td>
                      <td className="px-4 py-2.5 text-right">{l.for_rent}</td>
                      <td className="px-4 py-2.5 text-right">{l.sale_price_per_sqft ? `${formatINR(l.sale_price_per_sqft)}/sq ft` : "—"}</td>
                      <td className="px-4 py-2.5 text-right">{l.median_rent ? `${formatINR(l.median_rent)}/mo` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {faqs?.length ? (
          <section className="space-y-3">
            <h2 className="font-heading text-xl font-semibold">Questions people ask</h2>
            <div className="surface-panel divide-y divide-[color:var(--border)] p-0">
              {faqs.map((f) => (
                <details key={f.q} className="group px-4 py-3">
                  <summary className="cursor-pointer list-none font-medium">
                    <span className="inline-flex items-center gap-2">
                      <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90" />
                      {f.q}
                    </span>
                  </summary>
                  <p className="mt-2 pl-6 text-sm text-[color:var(--muted-foreground)]">{f.a}</p>
                </details>
              ))}
            </div>
          </section>
        ) : null}

        {nearby?.links.length ? (
          <nav className="space-y-3" aria-label={nearby.title}>
            <h2 className="font-heading text-xl font-semibold">{nearby.title}</h2>
            <div className="flex flex-wrap gap-2">
              {nearby.links.map((l) => (
                <Link key={l.href} href={l.href} className="search-chip">
                  {l.name}
                </Link>
              ))}
            </div>
          </nav>
        ) : null}
      </div>
      <PortalFooter />
    </main>
  );
}
