import { cache } from "react";
import { moveInBy } from "@/lib/properties/availability";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/viewer";
import { EMPTY_FILTERS, PAGE_SIZE, previewOnly, type PortalFilters, type PortalListing, type PortalListingDetail } from "@/lib/portal-format";

export * from "@/lib/portal-format";

// The public property portal on brix4.com. Data comes from SECURITY DEFINER database functions that only
// return public, available listings from active agencies, with the agency's public contact details.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SearchOptions = { limit?: number; ids?: string[]; since?: string; agency?: string };

export async function searchListings(f: PortalFilters, opts: SearchOptions = {}): Promise<{ listings: PortalListing[]; total: number }> {
  const supabase = await createClient();
  const limit = opts.limit ?? PAGE_SIZE;
  const { data, error } = await supabase.rpc("portal_search", {
    p_kind: f.kind,
    p_state: f.state,
    p_city: f.city,
    p_q: f.q,
    p_type: f.type,
    p_bhk: f.bhk,
    p_min: f.min,
    p_max: f.max,
    p_sort: f.sort,
    p_limit: limit,
    p_offset: (f.page - 1) * limit,
    p_furnishing: f.furnishing,
    p_possession: f.possession,
    p_amenities: f.amenities.length ? f.amenities : null,
    p_verified: f.verified || null,
    p_photos: f.photos || null,
    p_pets: f.pets || null,
    p_ids: opts.ids ?? null,
    p_since: opts.since ?? null,
    p_agency: opts.agency ?? null,
    p_locality: f.locality,
    p_posted_by: f.postedBy,
    p_pg_for: f.pgFor,
    p_sharing: f.sharing,
    p_meals: f.meals || null,
    p_available_by: moveInBy(f.moveIn)
  });
  if (error) throw error;
  const rows = (data ?? []) as (PortalListing & { total_count: number })[];
  return {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- drop the count from each row
    listings: rows.map(({ total_count, ...l }) => ({ ...l, price: Number(l.price) })),
    total: Number(rows[0]?.total_count ?? 0)
  };
}

/** Listings by id (shortlist, compare, recently viewed, similar), in the order given. */
export async function listingsByIds(ids: string[]): Promise<PortalListing[]> {
  const clean = [...new Set(ids.filter((id) => UUID.test(id)))].slice(0, 60);
  if (!clean.length) return [];
  const { listings } = await searchListings(EMPTY_FILTERS, { ids: clean, limit: 60 });
  return clean.map((id) => listings.find((l) => l.id === id)).filter((l): l is PortalListing => !!l);
}

export const getListing = cache(async (id: string): Promise<PortalListingDetail | null> => {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_listing", { p_id: id });
  if (error) throw error;
  const row = (data as PortalListingDetail[] | null)?.[0];
  if (!row) return null;
  const listing: PortalListingDetail = {
    ...row,
    price: Number(row.price),
    maintenance_monthly: row.maintenance_monthly == null ? null : Number(row.maintenance_monthly),
    deposit: row.deposit == null ? null : Number(row.deposit),
    agency_rating: row.agency_rating == null ? null : Number(row.agency_rating),
    agency_reviews: Number(row.agency_reviews)
  };
  return (await getViewer()) ? listing : previewOnly(listing);
});

export async function similarListings(id: string): Promise<PortalListing[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_similar", { p_id: id, p_limit: 6 });
  return listingsByIds(((data ?? []) as string[]).map(String));
}

export async function getPortalCities(): Promise<{ city: string; state: string | null; listings: number }[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_cities");
  return ((data ?? []) as { city: string; state: string | null; listings: number }[]).map((c) => ({ ...c, listings: Number(c.listings) }));
}

export type LocalityStats = {
  locality: string;
  listings: number;
  for_sale: number;
  for_rent: number;
  sale_price_per_sqft: number | null;
  median_rent: number | null;
};

export async function getLocalities(city: string): Promise<LocalityStats[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_localities", { p_city: city });
  return ((data ?? []) as LocalityStats[]).map((l) => ({
    ...l,
    listings: Number(l.listings),
    for_sale: Number(l.for_sale),
    for_rent: Number(l.for_rent),
    sale_price_per_sqft: l.sale_price_per_sqft == null ? null : Number(l.sale_price_per_sqft),
    median_rent: l.median_rent == null ? null : Number(l.median_rent)
  }));
}

export type PortalAgency = {
  name: string;
  slug: string;
  city: string | null;
  state: string | null;
  phone: string | null;
  whatsapp: string | null;
  rera: string | null;
  about: string | null;
  logo_url: string | null;
  verified: boolean;
  rating: number | null;
  reviews: number;
  listings: number;
  member_since: string;
};

export const getAgency = cache(async (slug: string): Promise<PortalAgency | null> => {
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_agency", { p_slug: slug });
  const row = (data as PortalAgency[] | null)?.[0];
  return row ? { ...row, rating: row.rating == null ? null : Number(row.rating), reviews: Number(row.reviews), listings: Number(row.listings) } : null;
});

export type AgencyReview = { rating: number; reviewer: string; comment: string | null; created_at: string };

export async function getAgencyReviews(slug: string): Promise<AgencyReview[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("agency_public_reviews", { p_slug: slug, p_limit: 20 });
  return (data ?? []) as AgencyReview[];
}

export type SitemapRow = { kind: "listing" | "city" | "locality" | "agency" | "project"; key: string; sub: string | null; updated_at: string };

export async function getSitemapRows(): Promise<SitemapRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_sitemap");
  return (data ?? []) as SitemapRow[];
}

export type TrendPoint = { month: string; sale_price_per_sqft: number | null; median_rent: number | null; sale_listings: number; rent_listings: number };

/** Monthly typical prices for the last 24 months (months with under 3 listings have no figure). */
export async function getLocalityTrend(city: string, locality?: string): Promise<TrendPoint[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_locality_trend", { p_city: city, p_locality: locality ?? null });
  return ((data ?? []) as TrendPoint[]).map((r) => ({
    month: r.month,
    sale_price_per_sqft: r.sale_price_per_sqft == null ? null : Number(r.sale_price_per_sqft),
    median_rent: r.median_rent == null ? null : Number(r.median_rent),
    sale_listings: Number(r.sale_listings),
    rent_listings: Number(r.rent_listings)
  }));
}

export type LocalityReview = {
  rating: number;
  connectivity: number | null;
  safety: number | null;
  amenities: number | null;
  lives_here: boolean;
  comment: string | null;
  reviewer: string;
  created_at: string;
};
export type LocalityReviewSummary = { avg: number; connectivity: number | null; safety: number | null; amenities: number | null; total: number };

export async function getLocalityReviews(city: string, locality: string): Promise<{ reviews: LocalityReview[]; summary: LocalityReviewSummary | null }> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_locality_reviews", { p_city: city, p_locality: locality, p_limit: 20 });
  const rows = (data ?? []) as (LocalityReview & { avg_rating: number; avg_connectivity: number | null; avg_safety: number | null; avg_amenities: number | null; total: number })[];
  const n = (v: number | null) => (v == null ? null : Number(v));
  return {
    reviews: rows,
    summary: rows[0]
      ? { avg: Number(rows[0].avg_rating), connectivity: n(rows[0].avg_connectivity), safety: n(rows[0].avg_safety), amenities: n(rows[0].avg_amenities), total: Number(rows[0].total) }
      : null
  };
}

export type PortalProjectUnit = { bhk: number | null; area_min: number | null; area_max: number | null; price_min: number | null; price_max: number | null };

export type PortalProject = {
  id: string;
  name: string;
  builder: string | null;
  city: string;
  state: string | null;
  locality: string | null;
  rera_number: string | null;
  stage: string;
  possession_date: string | null;
  description: string | null;
  amenities: string[];
  unit_types: PortalProjectUnit[];
  total_units: number | null;
  land_acres: number | null;
  hero_image_url: string | null;
  media_urls: string[];
  brochure_url: string | null;
  video_url: string | null;
  latitude: number | null;
  longitude: number | null;
  updated_at: string;
  agency_name: string;
  agency_slug: string | null;
  agency_phone: string | null;
  agency_whatsapp: string | null;
  agency_verified: boolean;
  listing_ids: string[];
};

export const getPortalProject = cache(async (id: string): Promise<PortalProject | null> => {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_project", { p_id: id });
  if (error) throw error;
  const row = (data as PortalProject[] | null)?.[0];
  if (!row) return null;
  const project = { ...row, land_acres: row.land_acres == null ? null : Number(row.land_acres) };
  if (await getViewer()) return project;
  // Same as portal_project does for signed-out callers.
  return {
    ...project,
    hero_image_url: project.hero_image_url ?? project.media_urls?.[0] ?? null,
    media_urls: [],
    amenities: [],
    rera_number: null,
    description: null,
    total_units: null,
    land_acres: null,
    brochure_url: null,
    video_url: null,
    latitude: null,
    longitude: null,
    agency_phone: null,
    agency_whatsapp: null
  };
});

export type PortalProjectCard = {
  id: string;
  name: string;
  builder: string | null;
  city: string;
  locality: string | null;
  stage: string;
  possession_date: string | null;
  hero_image_url: string | null;
  price_min: number | null;
  price_max: number | null;
  bhks: number[];
  agency_name: string;
  listings: number;
};

export async function getPortalProjects(city?: string | null, locality?: string | null, limit = 24): Promise<PortalProjectCard[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_projects", { p_city: city ?? null, p_locality: locality ?? null, p_limit: limit });
  return ((data ?? []) as PortalProjectCard[]).map((p) => ({
    ...p,
    price_min: p.price_min == null ? null : Number(p.price_min),
    price_max: p.price_max == null ? null : Number(p.price_max),
    listings: Number(p.listings)
  }));
}
