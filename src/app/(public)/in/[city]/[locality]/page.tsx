import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PlacePage } from "@/components/portal/place-page";
import { ProjectGrid } from "@/components/portal/project-card";
import { EMPTY_FILTERS, getLocalities, getLocalityReviews, getLocalityTrend, getPortalCities, getPortalProjects, placeSlug, searchListings } from "@/lib/portal";
import { portalUrl } from "@/lib/site";

type Props = { params: Promise<{ city: string; locality: string }> };

const findPlace = cache(async (citySlug: string, localitySlug: string) => {
  const city = (await getPortalCities()).find((c) => placeSlug(c.city) === citySlug);
  if (!city) return null;
  const locality = (await getLocalities(city.city)).find((l) => placeSlug(l.locality) === localitySlug);
  return locality ? { city: city.city, locality } : null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, locality } = await params;
  const p = await findPlace(city, locality);
  if (!p) return { title: "Not found | Brix4" };
  const name = `${p.locality.locality}, ${p.city}`;
  return {
    title: `Property in ${name}: ${p.locality.listings} homes for sale and rent | Brix4`,
    description: `Homes for sale and rent in ${name}, with typical prices. Call or WhatsApp local agents directly.`,
    alternates: { canonical: portalUrl(`/in/${placeSlug(p.city)}/${placeSlug(p.locality.locality)}`) }
  };
}

export default async function LocalityPage({ params }: Props) {
  const { city, locality } = await params;
  const p = await findPlace(city, locality);
  if (!p) notFound();
  const [{ listings, total }, trend, reviews, projects] = await Promise.all([
    searchListings({ ...EMPTY_FILTERS, city: p.city, locality: p.locality.locality }, { limit: 12 }),
    getLocalityTrend(p.city, p.locality.locality),
    getLocalityReviews(p.city, p.locality.locality),
    getPortalProjects(p.city, p.locality.locality, 6)
  ]);
  return (
    <PlacePage
      title={`Property in ${p.locality.locality}, ${p.city}`}
      crumbs={[
        { name: "Brix4", href: "/" },
        { name: p.city, href: `/in/${placeSlug(p.city)}` },
        { name: p.locality.locality, href: `/in/${placeSlug(p.city)}/${placeSlug(p.locality.locality)}` }
      ]}
      city={p.city}
      locality={p.locality.locality}
      stats={p.locality}
      listings={listings}
      total={total}
      trend={trend}
      reviews={reviews}
      projects={<ProjectGrid projects={projects} title={`New projects in ${p.locality.locality}`} />}
    />
  );
}
