// Rules behind the home seeker's account screens. No React Native imports, so they run in tests.
import { SHARED_LIVING, formatINR, isSharedLiving, moveInBy, type MoveIn, priceUnit, propertyLabel, roomFacts, roomSearchWords, startOfIstDay, typePlural } from "./shared";

/** What a saved search stores in buyer_searches.filters (same shape as the website's PortalFilters, no page or sort). */
export type SearchFilters = {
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
  possession: string | null;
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
};

export const fullFilters = (f: Partial<SearchFilters>): SearchFilters => ({
  kind: null, state: null, city: null, locality: null, q: null, type: null, bhk: null, min: null, max: null, furnishing: null,
  possession: null, amenities: [], verified: false, photos: false, pets: false, postedBy: null,
  pgFor: null, sharing: null, meals: false, moveIn: null, ...f
});

/** The filters the app's search screen sets. */
export type AppSearch = Pick<SearchFilters, "kind" | "city" | "q" | "type" | "bhk" | "max" | "pgFor" | "sharing" | "meals" | "moveIn">;

/** Rent, Buy or PG: switching clears the choices that only fit the other tabs, and keeps the place. */
export const searchTab = (tab: "rent" | "sale" | "pg", place: { city: string | null; q: string | null }): AppSearch => ({
  kind: tab === "sale" ? "sale" : "rent", type: tab === "pg" ? SHARED_LIVING : null, city: place.city, q: place.q,
  bhk: null, max: null, pgFor: null, sharing: null, meals: false, moveIn: null
});

/** "Up to" budget choices for each tab. */
export const MAX_BUDGETS = {
  rent: [10000, 15000, 25000, 40000, 60000],
  sale: [2500000, 5000000, 10000000, 20000000, 50000000],
  pg: [7000, 10000, 15000, 20000]
};

/** The app's filters as the website's query string, so the same search is saved only once per account. */
export function searchQuery(f: AppSearch) {
  const p = new URLSearchParams();
  if (f.kind) p.set("kind", f.kind);
  if (f.city) p.set("city", f.city);
  if (f.q) p.set("q", f.q);
  if (f.type) p.set("type", f.type);
  if (f.bhk) p.set("bhk", String(f.bhk));
  if (f.max) p.set("max", String(f.max));
  if (f.pgFor) p.set("for", f.pgFor);
  if (f.sharing) p.set("sharing", String(f.sharing));
  if (f.meals) p.set("meals", "1");
  if (f.moveIn) p.set("movein", f.moveIn);
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** "2 BHK homes for rent in Pune", worded like describeSearch on the website. */
export function searchLabel(input: Partial<SearchFilters>) {
  const f = fullFilters(input);
  const what = [f.bhk ? `${f.bhk}${f.bhk === 4 ? "+" : ""} BHK` : null, f.type ? typePlural(f.type) : f.bhk ? "homes" : "Properties"].filter(Boolean).join(" ");
  const kind = isSharedLiving(f.type) ? roomSearchWords(f) : f.kind === "rent" ? " for rent" : f.kind === "sale" ? " for sale" : "";
  const place = f.locality ?? f.q;
  const where = place ? ` in ${place}${f.city ? `, ${f.city}` : ""}` : f.city ? ` in ${f.city}` : f.state ? ` in ${f.state}` : " across India";
  const budget = f.max ? ` under ${formatINR(f.max)}` : f.min ? ` from ${formatINR(f.min)}` : "";
  const text = `${what}${kind}${where}${budget}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Arguments for portal_search, read the same way as the daily alert job (queue_search_alerts). */
export function searchArgs(input: Partial<SearchFilters>, limit: number, offset = 0) {
  const f = fullFilters(input);
  return {
    p_kind: f.kind, p_state: f.state, p_city: f.city, p_q: f.q?.trim() || null, p_type: f.type, p_bhk: f.bhk, p_min: f.min, p_max: f.max,
    p_sort: "newest", p_limit: limit, p_offset: offset, p_furnishing: f.furnishing, p_possession: f.possession,
    p_amenities: f.amenities.length ? f.amenities : null, p_verified: f.verified || null, p_photos: f.photos || null, p_pets: f.pets || null,
    p_ids: null, p_since: null, p_agency: null, p_locality: f.locality, p_posted_by: f.postedBy,
    p_pg_for: f.pgFor, p_sharing: f.sharing, p_meals: f.meals || null,
    p_available_by: moveInBy(f.moveIn)
  };
}

export const MAX_SAVED = 100;

/**
 * The shortlist after sign-in. The first time, homes saved on this phone are added to the account's.
 * Later the account's list wins, so a home removed on the website stays removed, and one person's list
 * is never added to another person's account on a shared phone. `syncedFor` is the user this phone last synced
 * for, with a leading "!" when it holds changes the account doesn't have yet.
 */
export function mergeSaved({ local, account, syncedFor, userId }: { local: string[]; account: string[]; syncedFor: string | null; userId: string }) {
  if (syncedFor !== null && syncedFor !== `!${userId}`) return { list: account.slice(0, MAX_SAVED), upload: [] as string[], user: userId };
  const list = [...new Set([...local, ...account])].slice(0, MAX_SAVED);
  return { list, upload: list.filter((id) => !account.includes(id)), user: userId };
}

/** Newest first, no repeats, at most 20 (same as the website). */
export const addRecent = (list: string[], id: string) => [id, ...list.filter((x) => x !== id)].slice(0, 20);

/** Requested visits split into coming up (soonest first) and past (latest first). */
export function splitVisits<T extends { visit_at: string | null }>(rows: T[], now = new Date()) {
  const visits = rows.filter((r): r is T & { visit_at: string } => !!r.visit_at);
  const at = (r: { visit_at: string }) => new Date(r.visit_at).getTime();
  return {
    upcoming: visits.filter((v) => at(v) >= now.getTime()).sort((a, b) => at(a) - at(b)),
    past: visits.filter((v) => at(v) < now.getTime()).sort((a, b) => at(b) - at(a))
  };
}

// ---------------------------------------------------------------------------
// Compare
// ---------------------------------------------------------------------------

export const MAX_COMPARE = 4;

/** Adds or removes a home; null when four are already picked. */
export function toggleCompare(list: string[], id: string): string[] | null {
  if (list.includes(id)) return list.filter((x) => x !== id);
  return list.length >= MAX_COMPARE ? null : [...list, id];
}

type Comparable = {
  price: number;
  listing_kind: "sale" | "rent";
  property_type: string;
  bedrooms: number | null;
  bathrooms: number | null;
  area_sqft: number | null;
  furnishing: string | null;
  possession?: string | null;
  locality: string | null;
  city: string;
  verified: boolean;
  agency_name: string;
  posted_by: "owner" | "agent";
  amenities?: string[] | null;
  pg_for?: string | null;
  room_sharing?: number[] | null;
  meals_included?: boolean | null;
};

/** Rows of the compare table. Rows where no home has a value are left out; a missing value shows as a dash. */
export function compareRows(homes: Comparable[]): { label: string; values: string[] }[] {
  const rows: [string, (l: Comparable) => string | null][] = [
    ["Price", (l) => `${formatINR(l.price)}${priceUnit(l)}`],
    ["Price per sq ft", (l) => (l.listing_kind === "sale" && l.area_sqft ? formatINR(Math.round(l.price / l.area_sqft)) : null)],
    ["Type", (l) => [l.bedrooms ? `${l.bedrooms} BHK` : null, propertyLabel("type", l.property_type)].filter(Boolean).join(" ")],
    ["Area", (l) => (l.area_sqft ? `${l.area_sqft} sq ft` : null)],
    ["Bathrooms", (l) => (l.bathrooms ? String(l.bathrooms) : null)],
    ["Furnishing", (l) => (l.furnishing ? propertyLabel("furnishing", l.furnishing) : null)],
    ["Possession", (l) => (l.possession === "ready" ? "Ready to move" : l.possession === "under_construction" ? "Under construction" : null)],
    ...["For", "Rooms", "Meals"].map((k): [string, (l: Comparable) => string | null] => [k, (l) => roomFacts(l).find((f) => f[0] === k)?.[1] ?? null]),
    ["Location", (l) => [l.locality, l.city].filter(Boolean).join(", ")],
    ["Verified", (l) => (l.verified ? "Yes" : "No")],
    ["Posted by", (l) => (l.posted_by === "owner" ? "Owner" : l.agency_name)]
  ];
  for (const a of new Set(homes.flatMap((l) => l.amenities ?? []))) rows.push([propertyLabel("amenity", a), (l) => (l.amenities?.includes(a) ? "Yes" : null)]);
  return rows
    .map(([label, get]) => ({ label, values: homes.map(get) }))
    .filter((r) => r.values.some(Boolean))
    .map((r) => ({ label: r.label, values: r.values.map((v) => v || "—") }));
}

// ---------------------------------------------------------------------------
// Price trend
// ---------------------------------------------------------------------------

export type TrendSeries = {
  bars: { month: string; value: number; share: number }[];
  first: { month: string; value: number };
  last: { month: string; value: number };
  /** Percent change from the first month to the last. */
  change: number;
};

/** Bars for one price line, or null with fewer than two months to compare. */
export function trendSeries(points: { month: string; sale_price_per_sqft: number | null; median_rent: number | null }[], kind: "rent" | "sale"): TrendSeries | null {
  const shown = points
    .map((p) => ({ month: p.month, value: kind === "rent" ? p.median_rent : p.sale_price_per_sqft }))
    .filter((p): p is { month: string; value: number } => !!p.value);
  if (shown.length < 2) return null;
  const max = Math.max(...shown.map((p) => p.value));
  const first = shown[0];
  const last = shown[shown.length - 1];
  return { bars: shown.map((p) => ({ ...p, share: p.value / max })), first, last, change: Math.round(((last.value - first.value) / first.value) * 100) };
}

/** "2026-11-01" -> "Nov 26" */
export const monthLabel = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });

// ---------------------------------------------------------------------------
// Site visits: the hours and limits book_portal_visit accepts (India time)
// ---------------------------------------------------------------------------

export const VISIT_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
export const hourLabel = (h: number) => `${h > 12 ? h - 12 : h} ${h >= 12 ? "pm" : "am"}`;
export const visitTime = (now: Date, day: number, hour: number) => new Date(startOfIstDay(now, day).getTime() + hour * 3_600_000);
export const visitTimeOk = (now: Date, when: Date) => when.getTime() >= now.getTime() + 3_600_000;
