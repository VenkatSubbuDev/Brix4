import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PlacePage } from "@/components/portal/place-page";
import { ProjectGrid } from "@/components/portal/project-card";
import { EMPTY_FILTERS, getLocalities, getLocalityTrend, getPortalCities, getPortalProjects, placeSlug, searchListings } from "@/lib/portal";
import { portalUrl } from "@/lib/site";
import { cityAlias, cityWithAlias, placeFaqs } from "@/lib/seo";

type Props = { params: Promise<{ city: string }> };

const findCity = cache(async (slug: string) => (await getPortalCities()).find((c) => placeSlug(c.city) === slug) ?? null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await findCity((await params).city);
  if (!c) return { title: "Not found | Brix4" };
  return {
    title: `Property in ${cityWithAlias(c.city)}: ${c.listings} ${c.listings === 1 ? "home" : "flats and houses"} for sale and rent | Brix4`,
    description: `${c.listings} flats, houses and plots for sale and rent in ${c.city}${cityAlias(c.city) ? ` (${cityAlias(c.city)})` : ""}, with property rates by locality. Call or WhatsApp the agent or owner directly. No fees for buyers.`,
    alternates: { canonical: portalUrl(`/in/${placeSlug(c.city)}`) }
  };
}

export default async function CityPage({ params }: Props) {
  const c = await findCity((await params).city);
  if (!c) notFound();
  const otherCities = (await getPortalCities()).filter((o) => o.city !== c.city).slice(0, 20);
  const [localities, { listings, total }, trend, projects] = await Promise.all([
    getLocalities(c.city),
    searchListings({ ...EMPTY_FILTERS, city: c.city }, { limit: 12 }),
    getLocalityTrend(c.city),
    getPortalProjects(c.city, null, 6)
  ]);
  const prices = localities.flatMap((l) => (l.sale_price_per_sqft ? [l.sale_price_per_sqft] : []));
  const rents = localities.flatMap((l) => (l.median_rent ? [l.median_rent] : []));
  const middle = (xs: number[]) => (xs.length ? xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null);
  const stats = {
    for_sale: localities.reduce((n, l) => n + l.for_sale, 0),
    for_rent: localities.reduce((n, l) => n + l.for_rent, 0),
    sale_price_per_sqft: middle(prices),
    median_rent: middle(rents)
  };
  return (
    <PlacePage
      title={`Property in ${c.city}`}
      crumbs={[
        { name: "Brix4", href: "/" },
        { name: c.city, href: `/in/${placeSlug(c.city)}` }
      ]}
      city={c.city}
      stats={stats}
      intro={`Flats, houses and plots for sale and rent in ${cityWithAlias(c.city)}, listed by local agents and owners. Compare property rates across ${localities.length} ${localities.length === 1 ? "locality" : "localities"}, see price trends and contact the lister directly.`}
      faqs={placeFaqs({ place: c.city, ...stats, localities })}
      nearby={{ title: "Property in other cities", links: otherCities.map((o) => ({ name: `Property in ${o.city}`, href: `/in/${placeSlug(o.city)}` })) }}
      listings={listings}
      total={total}
      localities={localities}
      trend={trend}
      projects={<ProjectGrid projects={projects} title={`New projects in ${c.city}`} />}
    />
  );
}
