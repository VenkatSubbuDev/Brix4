// The brix4.com property search, for home seekers in the app. Same public database functions as the website
// (portal_search, portal_listing, portal_cities, submit_portal_inquiry): only live, public listings come back.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "./supabase";

export type Listing = {
  id: string;
  title: string;
  property_type: string;
  listing_kind: "sale" | "rent";
  price: number;
  bedrooms: number | null;
  bathrooms: number | null;
  area_sqft: number | null;
  furnishing: string | null;
  locality: string | null;
  city: string;
  hero_image_url: string | null;
  verified: boolean;
  agency_name: string;
  agency_phone: string | null;
  agency_whatsapp: string | null;
  posted_by: "owner" | "agent";
  featured: boolean;
  possession?: string | null;
  amenities?: string[] | null;
};

export type ListingDetail = Listing & {
  description: string | null;
  media_urls: string[] | null;
  facing: string | null;
  floor_number: number | null;
  possession: string | null;
  maintenance_monthly: number | null;
  deposit: number | null;
  available_from: string | null;
  parking: string | null;
  pets_allowed: boolean | null;
  amenities: string[];
  rera_number: string | null;
};

export type Search = { kind: "sale" | "rent" | null; city: string | null; q: string | null; bhk: number | null };

export const PAGE = 20;

export async function searchListings(f: Search, page = 0): Promise<{ listings: Listing[]; total: number }> {
  const { data, error } = await supabase.rpc("portal_search", {
    p_kind: f.kind,
    p_state: null,
    p_city: f.city,
    p_q: f.q?.trim() || null,
    p_type: null,
    p_bhk: f.bhk,
    p_min: null,
    p_max: null,
    p_sort: "newest",
    p_limit: PAGE,
    p_offset: page * PAGE,
    p_furnishing: null,
    p_possession: null,
    p_amenities: null,
    p_verified: null,
    p_photos: null,
    p_pets: null,
    p_ids: null,
    p_since: null,
    p_agency: null,
    p_locality: null,
    p_posted_by: null
  });
  if (error) throw error;
  const rows = (data ?? []) as (Listing & { total_count: number })[];
  return { listings: rows.map((r) => ({ ...r, price: Number(r.price) })), total: Number(rows[0]?.total_count ?? 0) };
}

export async function listingsByIds(ids: string[]): Promise<Listing[]> {
  if (!ids.length) return [];
  const { data, error } = await supabase.rpc("portal_search", {
    p_kind: null, p_state: null, p_city: null, p_q: null, p_type: null, p_bhk: null, p_min: null, p_max: null,
    p_sort: "newest", p_limit: 60, p_offset: 0, p_furnishing: null, p_possession: null, p_amenities: null,
    p_verified: null, p_photos: null, p_pets: null, p_ids: ids.slice(0, 60), p_since: null, p_agency: null,
    p_locality: null, p_posted_by: null
  });
  if (error) throw error;
  const rows = ((data ?? []) as Listing[]).map((r) => ({ ...r, price: Number(r.price) }));
  return ids.map((id) => rows.find((r) => r.id === id)).filter((r): r is Listing => !!r);
}

export async function getListing(id: string): Promise<ListingDetail | null> {
  const { data, error } = await supabase.rpc("portal_listing", { p_id: id });
  if (error) throw error;
  const row = (data as ListingDetail[] | null)?.[0];
  if (!row) return null;
  const num = (v: unknown) => (v == null ? null : Number(v));
  return {
    ...row,
    price: Number(row.price),
    maintenance_monthly: num(row.maintenance_monthly),
    deposit: num(row.deposit),
    amenities: row.amenities ?? []
  };
}

export async function getCities(): Promise<{ city: string; listings: number }[]> {
  const { data } = await supabase.rpc("portal_cities");
  return ((data ?? []) as { city: string; listings: number }[]).map((c) => ({ city: c.city, listings: Number(c.listings) }));
}

/** "Contact agent" form. The listing's agency gets it as a lead. */
export async function sendEnquiry(propertyId: string, name: string, phone: string, message: string): Promise<string | null> {
  if (!name.trim()) return "Please enter your name.";
  if (phone.replace(/\D/g, "").length < 10) return "Please enter a 10-digit mobile number.";
  const { error } = await supabase.rpc("submit_portal_inquiry", {
    p_property_id: propertyId,
    p_name: name.trim(),
    p_phone: phone.trim(),
    p_message: message.trim().slice(0, 1000) || null
  });
  if (!error) return null;
  if (error.message.includes("phone")) return "Please enter a valid mobile number.";
  if (error.message.includes("no longer available")) return "This property is no longer available.";
  if (error.message.toLowerCase().includes("sign in")) return "Please sign in first.";
  return "Couldn't send. Please call or WhatsApp instead.";
}

// Shortlist kept on the phone, so it works without an account. lib/buyer.ts copies it to the account after sign-in.
const SAVED_KEY = "brix4-saved";

export async function getSaved(): Promise<string[]> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(SAVED_KEY)) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export const setSaved = (ids: string[]) => AsyncStorage.setItem(SAVED_KEY, JSON.stringify(ids));

export async function toggleSaved(id: string): Promise<boolean> {
  const list = await getSaved();
  const saved = !list.includes(id);
  const next = saved ? [id, ...list].slice(0, 100) : list.filter((x) => x !== id);
  await setSaved(next);
  return saved;
}
