import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatINR } from "@/lib/format";
import { filtersToQuery, placeSlug, type LocalityStats, type PortalListing } from "@/lib/portal";
import { portalUrl } from "@/lib/site";
import { ListingCard } from "./listing-card";
import { PortalFooter } from "./portal-footer";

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
  localities
}: {
  title: string;
  crumbs: Crumb[];
  city: string;
  locality?: string;
  stats: { for_sale: number; for_rent: number; sale_price_per_sqft: number | null; median_rent: number | null };
  listings: PortalListing[];
  total: number;
  localities?: LocalityStats[];
}) {
  const explore = (kind?: "sale" | "rent") => `/explore${filtersToQuery({ city, locality: locality ?? null, kind: kind ?? null })}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: portalUrl(c.href) }))
  };
  const tiles: [string, string | null, string][] = [
    ["Homes for sale", stats.for_sale ? String(stats.for_sale) : "0", explore("sale")],
    ["Homes for rent", stats.for_rent ? String(stats.for_rent) : "0", explore("rent")],
    ["Typical sale price", stats.sale_price_per_sqft ? `${formatINR(stats.sale_price_per_sqft)}/sq ft` : null, explore("sale")],
    ["Typical rent", stats.median_rent ? `${formatINR(stats.median_rent)}/mo` : null, explore("rent")]
  ];

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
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
      </div>
      <PortalFooter />
    </main>
  );
}
