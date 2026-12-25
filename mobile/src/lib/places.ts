// Prices and reviews of a city or locality: the same public database functions as brix4.com/in/[city]/[locality].
import { estimateArgs, toEstimate, type EstimateInput } from "./shared";
import { supabase } from "./supabase";
import { webUrl } from "./web";

const num = (v: unknown) => (v == null ? null : Number(v));

export type PlaceStats = { locality: string; listings: number; for_sale: number; for_rent: number; sale_price_per_sqft: number | null; median_rent: number | null };

export async function getLocalities(city: string): Promise<PlaceStats[]> {
  const { data, error } = await supabase.rpc("portal_localities", { p_city: city });
  if (error) throw error;
  return ((data ?? []) as PlaceStats[]).map((l) => ({
    locality: l.locality,
    listings: Number(l.listings),
    for_sale: Number(l.for_sale),
    for_rent: Number(l.for_rent),
    sale_price_per_sqft: num(l.sale_price_per_sqft),
    median_rent: num(l.median_rent)
  }));
}

export type TrendPoint = { month: string; sale_price_per_sqft: number | null; median_rent: number | null; sale_listings: number; rent_listings: number };

/** Middle prices by month for two years. The database leaves out months with under 3 listings. */
export async function getTrend(city: string, locality: string | null): Promise<TrendPoint[]> {
  const { data, error } = await supabase.rpc("portal_locality_trend", { p_city: city, p_locality: locality });
  if (error) throw error;
  return ((data ?? []) as TrendPoint[]).map((r) => ({
    month: r.month,
    sale_price_per_sqft: num(r.sale_price_per_sqft),
    median_rent: num(r.median_rent),
    sale_listings: Number(r.sale_listings),
    rent_listings: Number(r.rent_listings)
  }));
}

export type AreaReview = { rating: number; lives_here: boolean; comment: string | null; reviewer: string; created_at: string };
export type AreaScores = { overall: number; connectivity: number | null; safety: number | null; amenities: number | null; total: number };

export async function getAreaReviews(city: string, locality: string): Promise<{ reviews: AreaReview[]; scores: AreaScores | null }> {
  const { data, error } = await supabase.rpc("portal_locality_reviews", { p_city: city, p_locality: locality, p_limit: 20 });
  if (error) throw error;
  const rows = (data ?? []) as (AreaReview & { avg_rating: number; avg_connectivity: number | null; avg_safety: number | null; avg_amenities: number | null; total: number })[];
  const r = rows[0];
  return {
    reviews: rows,
    scores: r ? { overall: Number(r.avg_rating), connectivity: num(r.avg_connectivity), safety: num(r.avg_safety), amenities: num(r.avg_amenities), total: Number(r.total) } : null
  };
}

export type ReviewInput = { name: string; rating: number; connectivity: number; safety: number; amenities: number; livesHere: boolean; comment: string };

/** Returns an error message, or null when saved. A second review of the same area replaces the first. */
export async function sendAreaReview(city: string, locality: string, r: ReviewInput): Promise<string | null> {
  if (!r.rating) return "Pick an overall rating.";
  if (!r.name.trim()) return "Please enter your name.";
  const { error } = await supabase.rpc("submit_locality_review", {
    p_city: city,
    p_locality: locality,
    p_name: r.name.trim().slice(0, 80),
    p_rating: r.rating,
    p_connectivity: r.connectivity || null,
    p_safety: r.safety || null,
    p_amenities: r.amenities || null,
    p_lives_here: r.livesHere,
    p_comment: r.comment.trim().slice(0, 1000) || null
  });
  return error ? "Couldn't save your review. Please try again." : null;
}

/** Null when Brix4 has fewer than five similar homes in the city. */
export async function getEstimate(input: EstimateInput) {
  const { data, error } = await supabase.rpc("portal_price_estimate", estimateArgs(input));
  if (error) throw error;
  return toEstimate(data);
}

export type Nearby = { groups: { kind: string; label: string; places: { name: string; distance: string }[] }[]; centre: boolean };

/** Metro, schools, hospitals and more near a home, from the website (signed-in people only). Null when it can't be read. */
export async function getNearby(home: { latitude: number | null; longitude: number | null; locality: string | null; city: string }): Promise<Nearby | null> {
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return null;
    const q = new URLSearchParams({ city: home.city });
    if (home.locality) q.set("locality", home.locality);
    if (home.latitude != null && home.longitude != null) {
      q.set("lat", String(home.latitude));
      q.set("lng", String(home.longitude));
    }
    const res = await fetch(webUrl(`https://brix4.com/api/nearby?${q}`), { headers: { Authorization: `Bearer ${data.session.access_token}` } });
    return res.ok ? ((await res.json()) as Nearby) : null;
  } catch {
    return null;
  }
}
