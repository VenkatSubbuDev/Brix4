// Sponsored cards in the home search. Ads are made and paid for on the website; the app only shows and counts them.
import type { AppSearch } from "./buyer-logic";
import { supabase } from "./supabase";

export type SponsoredAd = {
  ad_id: string;
  target_kind: "property" | "project" | "agency";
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

/** One running ad for this search, or null. Any error means no ad. */
export async function sponsoredFor(f: Pick<AppSearch, "city" | "kind"> & Partial<AppSearch>, exclude: string | null = null): Promise<SponsoredAd | null> {
  if (!f.city) return null;
  try {
    const { data } = await supabase.rpc("portal_ads", {
      p_city: f.city, p_kind: f.kind, p_type: f.type ?? null, p_bhk: f.bhk ?? null, p_max: f.max ?? null, p_exclude: exclude
    });
    const ad = (data as SponsoredAd[] | null)?.[0];
    return ad ? { ...ad, price: ad.price == null ? null : Number(ad.price) } : null;
  } catch {
    return null;
  }
}

const quiet = () => {};
export const adSeen = (id: string) => void supabase.rpc("ad_seen", { p_ad: id }).then(quiet, quiet);

// Contact details need sign-in, so a tap can come before the account. Kept until its listing opens signed in.
let tapped: { ad: string; listing: string } | null = null;

export function adTapped(ad: SponsoredAd) {
  if (ad.target_kind === "property") tapped = { ad: ad.ad_id, listing: ad.target_id };
  supabase.rpc("ad_tapped", { p_ad: ad.ad_id }).then(quiet, quiet);
}

/** Links the tap to the account, so an enquiry can be counted for the ad. */
export function linkTap(listing: string) {
  if (tapped?.listing !== listing) return;
  supabase.rpc("ad_tapped", { p_ad: tapped.ad, p_count: false }).then(quiet, quiet);
  tapped = null;
}
