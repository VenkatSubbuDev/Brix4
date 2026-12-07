import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PlacePage } from "@/components/portal/place-page";
import { ProjectGrid } from "@/components/portal/project-card";
import { EMPTY_FILTERS, getLocalities, getLocalityTrend, getPortalCities, getPortalProjects, placeSlug, searchListings } from "@/lib/portal";
import { portalUrl } from "@/lib/site";

type Props = { params: Promise<{ city: string }> };

const findCity = cache(async (slug: string) => (await getPortalCities()).find((c) => placeSlug(c.city) === slug) ?? null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await findCity((await params).city);
  if (!c) return { title: "Not found | Brix4" };
  return {
    title: `Property in ${c.city}: ${c.listings} homes for sale and rent | Brix4`,
    description: `Flats, houses and plots for sale and rent in ${c.city}, with typical prices by locality. Call or WhatsApp local agents directly.`,
    alternates: { canonical: portalUrl(`/in/${placeSlug(c.city)}`) }
  };
}

export default async function CityPage({ params }: Props) {
  const c = await findCity((await params).city);
  if (!c) notFound();
  const [localities, { listings, total }, trend, projects] = await Promise.all([
    getLocalities(c.city),
    searchListings({ ...EMPTY_FILTERS, city: c.city }, { limit: 12 }),
    getLocalityTrend(c.city),
    getPortalProjects(c.city, null, 6)
  ]);
  const prices = localities.flatMap((l) => (l.sale_price_per_sqft ? [l.sale_price_per_sqft] : []));
  const rents = localities.flatMap((l) => (l.median_rent ? [l.median_rent] : []));
  const middle = (xs: number[]) => (xs.length ? xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null);
  return (
    <PlacePage
      title={`Property in ${c.city}`}
      crumbs={[
        { name: "Brix4", href: "/" },
        { name: c.city, href: `/in/${placeSlug(c.city)}` }
      ]}
      city={c.city}
      stats={{
        for_sale: localities.reduce((n, l) => n + l.for_sale, 0),
        for_rent: localities.reduce((n, l) => n + l.for_rent, 0),
        sale_price_per_sqft: middle(prices),
        median_rent: middle(rents)
      }}
      listings={listings}
      total={total}
      localities={localities}
      trend={trend}
      projects={<ProjectGrid projects={projects} title={`New projects in ${c.city}`} />}
    />
  );
}
