import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { LISTING_PROPERTY_TYPES } from "@/lib/properties/constants";
import { canonicalCity, stateByName } from "@/lib/india-locations";
import { formatINR, parseIndianAmount } from "@/lib/format";

// The public property portal on brix4.com. Data comes from SECURITY DEFINER database functions that only
// return public, available listings from active agencies, with the agency's public contact details.

export type PortalListing = {
  id: string;
  title: string;
  property_type: string;
  listing_kind: "sale" | "rent";
  market: string | null;
  price: number;
  bedrooms: number | null;
  bathrooms: number | null;
  area_sqft: number | null;
  furnishing: string | null;
  possession: string | null;
  locality: string | null;
  city: string;
  state: string | null;
  project_name: string | null;
  hero_image_url: string | null;
  photo_count: number;
  created_at: string;
  agency_name: string;
  agency_slug: string | null;
  agency_phone: string | null;
  agency_whatsapp: string | null;
};

export type PortalListingDetail = Omit<PortalListing, "photo_count"> & {
  facing: string | null;
  floor_number: number | null;
  description: string | null;
  rera_number: string | null;
  media_urls: string[] | null;
  latitude: number | null;
  longitude: number | null;
  agency_rera: string | null;
};

export type PortalFilters = {
  kind: "sale" | "rent" | null;
  state: string | null;
  city: string | null;
  q: string | null;
  type: string | null;
  bhk: number | null;
  min: number | null;
  max: number | null;
  sort: "newest" | "price_low" | "price_high";
  page: number;
};

export const PAGE_SIZE = 24;

export const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "price_low", label: "Price: low to high" },
  { value: "price_high", label: "Price: high to low" }
] as const;

export const BHK_OPTIONS = [
  { value: "1", label: "1 BHK" },
  { value: "2", label: "2 BHK" },
  { value: "3", label: "3 BHK" },
  { value: "4", label: "4+ BHK" }
] as const;

/** Budget choices, in rupees. Rent budgets are monthly. */
export const BUDGETS = {
  sale: [
    { value: "2500000", label: "₹25 L" },
    { value: "5000000", label: "₹50 L" },
    { value: "7500000", label: "₹75 L" },
    { value: "10000000", label: "₹1 Cr" },
    { value: "15000000", label: "₹1.5 Cr" },
    { value: "20000000", label: "₹2 Cr" },
    { value: "30000000", label: "₹3 Cr" },
    { value: "50000000", label: "₹5 Cr" }
  ],
  rent: [
    { value: "10000", label: "₹10K" },
    { value: "15000", label: "₹15K" },
    { value: "25000", label: "₹25K" },
    { value: "40000", label: "₹40K" },
    { value: "60000", label: "₹60K" },
    { value: "100000", label: "₹1 L" }
  ]
} as const;

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || null;
const amount = (v: string | null) => (v ? (/^\d+$/.test(v) ? Number(v) : parseIndianAmount(v)) : null);

/** Reads /explore?kind=rent&city=Pune&bhk=2&max=40000 into filters, ignoring anything unknown. */
export function parseFilters(params: Params): PortalFilters {
  const kind = one(params.kind);
  const type = one(params.type);
  const bhk = Number(one(params.bhk));
  const sort = one(params.sort);
  const page = Number(one(params.page));
  const state = one(params.state);
  return {
    kind: kind === "sale" || kind === "rent" ? kind : null,
    state: state ? (stateByName(state)?.name ?? null) : null,
    city: one(params.city) ? canonicalCity(one(params.city)!.slice(0, 60)) || null : null,
    q: one(params.q)?.slice(0, 80) ?? null,
    type: LISTING_PROPERTY_TYPES.some((t) => t.value === type) ? type : null,
    bhk: Number.isInteger(bhk) && bhk >= 1 && bhk <= 4 ? bhk : null,
    min: amount(one(params.min)),
    max: amount(one(params.max)),
    sort: sort === "price_low" || sort === "price_high" ? sort : "newest",
    page: Number.isInteger(page) && page > 1 && page < 500 ? page : 1
  };
}

/** The same filters as a query string, for links (pages, removing one filter). */
export function filtersToQuery(f: Partial<PortalFilters>) {
  const q = new URLSearchParams();
  if (f.kind) q.set("kind", f.kind);
  if (f.state) q.set("state", f.state);
  if (f.city) q.set("city", f.city);
  if (f.q) q.set("q", f.q);
  if (f.type) q.set("type", f.type);
  if (f.bhk) q.set("bhk", String(f.bhk));
  if (f.min) q.set("min", String(f.min));
  if (f.max) q.set("max", String(f.max));
  if (f.sort && f.sort !== "newest") q.set("sort", f.sort);
  if (f.page && f.page > 1) q.set("page", String(f.page));
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** "2 BHK flats for rent in Pune" style heading for the results page. */
export function describeSearch(f: PortalFilters) {
  const type = f.type ? (LISTING_PROPERTY_TYPES.find((t) => t.value === f.type)?.label ?? "Properties") : null;
  const what = [f.bhk ? `${f.bhk}${f.bhk === 4 ? "+" : ""} BHK` : null, type ? `${type.toLowerCase()}s` : f.bhk ? "homes" : "Properties"]
    .filter(Boolean)
    .join(" ");
  const kind = f.kind === "rent" ? " for rent" : f.kind === "sale" ? " for sale" : "";
  const where = f.q ? ` in ${f.q}${f.city ? `, ${f.city}` : ""}` : f.city ? ` in ${f.city}` : f.state ? ` in ${f.state}` : " across India";
  const budget = f.max ? ` under ${formatINR(f.max)}` : f.min ? ` from ${formatINR(f.min)}` : "";
  const text = `${what}${kind}${where}${budget}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export async function searchListings(f: PortalFilters): Promise<{ listings: PortalListing[]; total: number }> {
  const supabase = await createClient();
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
    p_limit: PAGE_SIZE,
    p_offset: (f.page - 1) * PAGE_SIZE
  });
  if (error) throw error;
  const rows = (data ?? []) as (PortalListing & { total_count: number })[];
  return {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- drop the count from each row
    listings: rows.map(({ total_count, ...l }) => ({ ...l, price: Number(l.price) })),
    total: Number(rows[0]?.total_count ?? 0)
  };
}

export const getListing = cache(async (id: string): Promise<PortalListingDetail | null> => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_listing", { p_id: id });
  if (error) throw error;
  const row = (data as PortalListingDetail[] | null)?.[0];
  return row ? { ...row, price: Number(row.price) } : null;
});

export async function getPortalCities(): Promise<{ city: string; state: string | null; listings: number }[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("portal_cities");
  return ((data ?? []) as { city: string; state: string | null; listings: number }[]).map((c) => ({ ...c, listings: Number(c.listings) }));
}

/** "₹45K/month" for rent, "₹1.2 Cr" for sale. */
export function listingPrice(l: { price: number; listing_kind: string }) {
  return `${formatINR(l.price)}${l.listing_kind === "rent" ? "/month" : ""}`;
}

/** "3 BHK apartment" / "Plot" / "Office". */
export function listingHeadline(l: { bedrooms: number | null; property_type: string }) {
  const type = LISTING_PROPERTY_TYPES.find((t) => t.value === l.property_type)?.label ?? "Property";
  return l.bedrooms ? `${l.bedrooms} BHK ${type.toLowerCase()}` : type;
}
