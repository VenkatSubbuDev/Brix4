import { createClient } from "@/lib/supabase/server";
import type { PortalFilters } from "@/lib/portal-format";

export type AdStatus = "review" | "approved" | "running" | "rejected" | "stopped";
export type Ad = {
  id: string;
  target_kind: "property" | "project" | "agency";
  target_id: string;
  title: string;
  /** The listing, project or agency is on Brix4 right now. Otherwise the ad waits, hidden. */
  live: boolean;
  city: string;
  listing_kind: "sale" | "rent" | null;
  product_code: string;
  is_free: boolean;
  status: AdStatus;
  staff_note: string | null;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  views: number;
  taps: number;
  leads: number;
  paid_paise: number;
};
export type AdminAd = Ad & { org_id: string; org_name: string; slug: string | null };

/** What visitors see. */
export type SponsoredAd = {
  ad_id: string;
  target_kind: Ad["target_kind"];
  target_id: string;
  slug: string | null;
  title: string;
  place: string | null;
  image_url: string | null;
  price: number | null;
  listing_kind: "sale" | "rent" | null;
  property_type: string | null;
  bedrooms: number | null;
  agency_name: string;
};

const numbers = <T extends Ad>(rows: unknown) =>
  ((rows ?? []) as T[]).map((a) => ({ ...a, views: Number(a.views), taps: Number(a.taps), leads: Number(a.leads), paid_paise: Number(a.paid_paise) }));

export async function getOrgAds(orgId: string): Promise<Ad[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("org_ads", { p_org: orgId });
  if (error) throw error;
  return numbers<Ad>(data);
}

export async function getAllAds(): Promise<AdminAd[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_ads");
  if (error) throw error;
  return numbers<AdminAd>(data);
}

/** Things the agency can advertise: its live listings and projects. */
export async function getAdTargets(orgId: string) {
  const supabase = await createClient();
  const [listings, projects] = await Promise.all([
    supabase.from("properties").select("id, title, city").eq("org_id", orgId).eq("is_public", true).eq("status", "available").order("title").limit(500),
    supabase.from("projects").select("id, name, city").eq("org_id", orgId).eq("is_public", true).order("name").limit(200)
  ]);
  if (listings.error) throw listings.error;
  if (projects.error) throw projects.error;
  return {
    listings: listings.data as { id: string; title: string; city: string }[],
    projects: projects.data as { id: string; name: string; city: string }[]
  };
}

/** One running ad for this search, or null. Ads never break a page, so any error means no ad. */
export async function sponsoredFor(
  f: Pick<PortalFilters, "city" | "kind"> & Partial<Pick<PortalFilters, "type" | "bhk" | "min" | "max" | "postedBy">>,
  exclude: string | null = null
): Promise<SponsoredAd | null> {
  if (!f.city || f.postedBy === "owner") return null; // ads are by agencies
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_ads", {
    p_city: f.city,
    p_kind: f.kind,
    p_type: f.type ?? null,
    p_bhk: f.bhk ?? null,
    p_min: f.min ?? null,
    p_max: f.max ?? null,
    p_exclude: exclude
  });
  if (error) console.error("portal_ads", error.message);
  const ad = (data as SponsoredAd[] | null)?.[0];
  return ad ? { ...ad, price: ad.price == null ? null : Number(ad.price) } : null;
}
