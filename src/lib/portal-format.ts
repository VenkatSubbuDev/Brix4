// Portal types and helpers that are safe in the browser too (no server imports).
import { formatINR, parseIndianAmount } from "@/lib/format";
import { canonicalCity, stateByName } from "@/lib/india-locations";
import { MOVE_IN, type MoveIn } from "@/lib/properties/availability";
import { AMENITIES, FURNISHING, LISTING_PROPERTY_TYPES, ROOM_SHARING, SEARCH_PROPERTY_TYPES, SHARED_LIVING, isSharedLiving, priceUnit, roomSearchWords, typePlural } from "@/lib/properties/constants";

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
  amenities: string[];
  latitude: number | null;
  longitude: number | null;
  verified: boolean;
  created_at: string;
  agency_name: string;
  agency_slug: string | null;
  agency_phone: string | null;
  agency_whatsapp: string | null;
  agency_verified: boolean;
  /** "owner": posted by a private owner (agency_* fields are the owner; phone hidden until the visitor signs in). */
  posted_by: "owner" | "agent";
  featured: boolean;
  pg_for: string | null;
  room_sharing: number[] | null;
  meals_included: boolean | null;
  /** The day it becomes free; null means now, or not said. */
  available_from: string | null;
};

export type PortalListingDetail = Omit<PortalListing, "photo_count"> & {
  facing: string | null;
  floor_number: number | null;
  description: string | null;
  rera_number: string | null;
  media_urls: string[] | null;
  video_url: string | null;
  floor_plan_url: string | null;
  maintenance_monthly: number | null;
  deposit: number | null;
  parking: string | null;
  pets_allowed: boolean | null;
  updated_at: string;
  agency_rera: string | null;
  agency_rating: number | null;
  agency_reviews: number;
};

/**
 * What a signed-out visitor, or Google, may see of a property. The database already does this (portal_listing);
 * doing it here too means a details page can't open up if the two are ever out of step.
 */
export function previewOnly(l: PortalListingDetail): PortalListingDetail {
  return {
    ...l,
    hero_image_url: l.hero_image_url ?? l.media_urls?.[0] ?? null,
    media_urls: [],
    amenities: [],
    market: null,
    bathrooms: null,
    furnishing: null,
    possession: null,
    project_name: null,
    latitude: null,
    longitude: null,
    agency_phone: null,
    agency_whatsapp: null,
    facing: null,
    floor_number: null,
    description: null,
    rera_number: null,
    video_url: null,
    floor_plan_url: null,
    maintenance_monthly: null,
    deposit: null,
    parking: null,
    pets_allowed: null,
    agency_rera: null,
    pg_for: null,
    room_sharing: null,
    meals_included: null
  };
}

export type PortalFilters = {
  kind: "sale" | "rent" | null;
  state: string | null;
  city: string | null;
  locality: string | null;
  q: string | null;
  type: string | null;
  bhk: number | null;
  min: number | null;
  max: number | null;
  furnishing: string | null;
  possession: "ready" | "under_construction" | null;
  amenities: string[];
  verified: boolean;
  photos: boolean;
  pets: boolean;
  postedBy: "owner" | "agent" | null;
  /** PGs and shared rooms only. */
  pgFor: "men" | "women" | null;
  sharing: number | null;
  meals: boolean;
  moveIn: MoveIn | null;
  sort: "newest" | "price_low" | "price_high" | "verified";
  page: number;
};

export const PAGE_SIZE = 24;

export const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "verified", label: "Verified first" },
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

export const EMPTY_FILTERS: PortalFilters = {
  kind: null, state: null, city: null, locality: null, q: null, type: null, bhk: null, min: null, max: null,
  furnishing: null, possession: null, amenities: [], verified: false, photos: false, pets: false, postedBy: null,
  pgFor: null, sharing: null, meals: false, moveIn: null, sort: "newest", page: 1
};

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || null;
const all = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? v.split(",") : []).map((x) => x.trim()).filter(Boolean);
const amount = (v: string | null) => (v ? (/^\d+$/.test(v) ? Number(v) : parseIndianAmount(v)) : null);
const flag = (v: string | string[] | undefined) => ["1", "true", "on", "yes"].includes(one(v) ?? "");

/** Reads /explore?kind=rent&city=Pune&bhk=2&max=40000&amenities=gym,lift into filters, ignoring anything unknown. */
export function parseFilters(params: Params): PortalFilters {
  // "PG / rooms" in the search box is rent plus the shared type.
  const pg = one(params.kind) === "pg";
  const kind = pg ? "rent" : one(params.kind);
  const type = pg && !isSharedLiving(one(params.type)) ? SHARED_LIVING : one(params.type);
  const shared = isSharedLiving(type);
  const pgFor = one(params.for);
  const sharing = Number(one(params.sharing));
  const bhk = Number(one(params.bhk));
  const sort = one(params.sort);
  const page = Number(one(params.page));
  const state = one(params.state);
  const furnishing = one(params.furnishing);
  const possession = one(params.possession);
  const by = one(params.by);
  return {
    kind: kind === "sale" || kind === "rent" ? kind : null,
    state: state ? (stateByName(state)?.name ?? null) : null,
    city: one(params.city) ? canonicalCity(one(params.city)!.slice(0, 60)) || null : null,
    locality: one(params.locality)?.slice(0, 80) ?? null,
    q: one(params.q)?.slice(0, 80) ?? null,
    type: SEARCH_PROPERTY_TYPES.some((t) => t.value === type) ? type : null,
    bhk: Number.isInteger(bhk) && bhk >= 1 && bhk <= 4 ? bhk : null,
    min: amount(one(params.min)),
    max: amount(one(params.max)),
    furnishing: FURNISHING.some((f) => f.value === furnishing) ? furnishing : null,
    possession: possession === "ready" || possession === "under_construction" ? possession : null,
    amenities: [...new Set(all(params.amenities).filter((a) => AMENITIES.some((x) => x.value === a)))].slice(0, 10),
    verified: flag(params.verified),
    photos: flag(params.photos),
    pets: flag(params.pets),
    postedBy: by === "owner" || by === "agent" ? by : null,
    pgFor: shared && (pgFor === "men" || pgFor === "women") ? pgFor : null,
    sharing: shared && ROOM_SHARING.some((s) => s.value === sharing) ? sharing : null,
    meals: shared && flag(params.meals),
    moveIn: MOVE_IN.find((m) => m.value === one(params.movein))?.value ?? null,
    sort: sort === "price_low" || sort === "price_high" || sort === "verified" ? sort : "newest",
    page: Number.isInteger(page) && page > 1 && page < 500 ? page : 1
  };
}

/** The same filters as a query string, for links (pages, removing one filter, saved searches). */
export function filtersToQuery(f: Partial<PortalFilters>) {
  const q = new URLSearchParams();
  if (f.kind) q.set("kind", f.kind);
  if (f.state) q.set("state", f.state);
  if (f.city) q.set("city", f.city);
  if (f.locality) q.set("locality", f.locality);
  if (f.q) q.set("q", f.q);
  if (f.type) q.set("type", f.type);
  if (f.bhk) q.set("bhk", String(f.bhk));
  if (f.min) q.set("min", String(f.min));
  if (f.max) q.set("max", String(f.max));
  if (f.furnishing) q.set("furnishing", f.furnishing);
  if (f.possession) q.set("possession", f.possession);
  if (f.amenities?.length) q.set("amenities", f.amenities.join(","));
  if (f.verified) q.set("verified", "1");
  if (f.photos) q.set("photos", "1");
  if (f.pets) q.set("pets", "1");
  if (f.postedBy) q.set("by", f.postedBy);
  if (f.pgFor) q.set("for", f.pgFor);
  if (f.sharing) q.set("sharing", String(f.sharing));
  if (f.meals) q.set("meals", "1");
  if (f.moveIn) q.set("movein", f.moveIn);
  if (f.sort && f.sort !== "newest") q.set("sort", f.sort);
  if (f.page && f.page > 1) q.set("page", String(f.page));
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** "2 BHK flats for rent in Pune" style heading for the results page. */
export function describeSearch(f: PortalFilters) {
  const what = [f.bhk ? `${f.bhk}${f.bhk === 4 ? "+" : ""} BHK` : null, f.type ? typePlural(f.type) : f.bhk ? "homes" : "Properties"]
    .filter(Boolean)
    .join(" ");
  const kind = isSharedLiving(f.type) ? roomSearchWords(f) : f.kind === "rent" ? " for rent" : f.kind === "sale" ? " for sale" : "";
  const place = f.locality ?? f.q;
  const where = place ? ` in ${place}${f.city ? `, ${f.city}` : ""}` : f.city ? ` in ${f.city}` : f.state ? ` in ${f.state}` : " across India";
  const budget = f.max ? ` under ${formatINR(f.max)}` : f.min ? ` from ${formatINR(f.min)}` : "";
  const text = `${what}${kind}${where}${budget}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "₹45K/month" for rent, "₹8K/month per bed" for a PG, "₹1.2 Cr" for sale. */
export function listingPrice(l: { price: number; listing_kind: string; property_type?: string }) {
  return `${formatINR(l.price)}${priceUnit(l)}`;
}

/** "3 BHK apartment" / "Plot" / "Office". */
export function listingHeadline(l: { bedrooms: number | null; property_type: string }) {
  const type = LISTING_PROPERTY_TYPES.find((t) => t.value === l.property_type)?.label ?? "Property";
  if (l.property_type === "pg_hostel") return type;
  if (l.property_type === "shared_room") return l.bedrooms ? `Room in a shared ${l.bedrooms} BHK` : type;
  return l.bedrooms ? `${l.bedrooms} BHK ${type.toLowerCase()}` : type;
}

/** "₹8,900/sq ft" for sales with an area. */
export function pricePerSqft(l: { price: number; area_sqft: number | null; listing_kind: string }) {
  if (l.listing_kind !== "sale" || !l.area_sqft) return null;
  return `₹${Math.round(l.price / l.area_sqft).toLocaleString("en-IN")}/sq ft`;
}

export { emi } from "@/lib/format";

/** URL piece for a city or locality: "Banjara Hills" -> "banjara-hills". */
export const placeSlug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** YouTube links become an embeddable URL; anything else is shown as a link. */
export function youtubeEmbed(url: string | null) {
  if (!url) return null;
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null;
}

/** Why a visitor reports a listing. Same values as report_listing in the database. */
export const REPORT_REASONS = [
  { value: "sold_or_rented", label: "Already sold or rented" },
  { value: "wrong_price", label: "Wrong price" },
  { value: "wrong_details", label: "Wrong photos or details" },
  { value: "fake", label: "Fake or spam listing" },
  { value: "broker_not_responding", label: "Agent not responding" },
  { value: "other", label: "Something else" }
];

/** The next 14 days in India time, for the day picker. Built on the server and passed in. */
export function nextVisitDays(now: Date) {
  const out: { value: string; label: string }[] = [];
  for (let i = 1; i <= 14; i++) {
    const d = new Date(now.getTime() + i * 86400000);
    out.push({
      value: d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }),
      label: d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" })
    });
  }
  return out;
}
