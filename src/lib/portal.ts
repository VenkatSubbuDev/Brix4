import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { EMPTY_FILTERS, PAGE_SIZE, type PortalFilters, type PortalListing, type PortalListingDetail } from "@/lib/portal-format";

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
    p_locality: f.locality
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
  return {
    ...row,
    price: Number(row.price),
    maintenance_monthly: row.maintenance_monthly == null ? null : Number(row.maintenance_monthly),
    deposit: row.deposit == null ? null : Number(row.deposit),
    agency_rating: row.agency_rating == null ? null : Number(row.agency_rating),
    agency_reviews: Number(row.agency_reviews)
  };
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

export type SitemapRow = { kind: "listing" | "city" | "locality" | "agency"; key: string; sub: string | null; updated_at: string };

export async function getSitemapRows(): Promise<SitemapRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_sitemap");
  return (data ?? []) as SitemapRow[];
}
