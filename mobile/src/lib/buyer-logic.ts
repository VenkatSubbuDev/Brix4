// Rules behind the home seeker's account screens. No React Native imports, so they run in tests.
import { LISTING_PROPERTY_TYPES, formatINR } from "./shared";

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
};

export const fullFilters = (f: Partial<SearchFilters>): SearchFilters => ({
  kind: null, state: null, city: null, locality: null, q: null, type: null, bhk: null, min: null, max: null, furnishing: null,
  possession: null, amenities: [], verified: false, photos: false, pets: false, postedBy: null, ...f
});

/** The app's four filters as the website's query string, so the same search is saved only once per account. */
export function searchQuery(f: Pick<SearchFilters, "kind" | "city" | "q" | "bhk">) {
  const p = new URLSearchParams();
  if (f.kind) p.set("kind", f.kind);
  if (f.city) p.set("city", f.city);
  if (f.q) p.set("q", f.q);
  if (f.bhk) p.set("bhk", String(f.bhk));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** "2 BHK homes for rent in Pune", worded like describeSearch on the website. */
export function searchLabel(input: Partial<SearchFilters>) {
  const f = fullFilters(input);
  const type = f.type ? (LISTING_PROPERTY_TYPES.find((t) => t.value === f.type)?.label ?? "property") : null;
  const what = [f.bhk ? `${f.bhk}${f.bhk === 4 ? "+" : ""} BHK` : null, type ? `${type.toLowerCase()}s` : f.bhk ? "homes" : "Properties"].filter(Boolean).join(" ");
  const kind = f.kind === "rent" ? " for rent" : f.kind === "sale" ? " for sale" : "";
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
    p_ids: null, p_since: null, p_agency: null, p_locality: f.locality, p_posted_by: f.postedBy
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
