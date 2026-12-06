import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

/** Vercel sends the visitor's approximate location as URL-encoded headers. Locally they are missing. */
export function locationFromHeaders(h: Headers) {
  const read = (name: string) => {
    const value = h.get(name);
    if (!value) return null;
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  };
  return {
    city: read("x-vercel-ip-city"),
    region: read("x-vercel-ip-country-region"),
    country: read("x-vercel-ip-country")
  };
}

/**
 * Marks the signed-in user as active, with the city their network is in (no GPS, no prompt).
 * The database writes at most every 10 minutes per user. Never blocks the page on failure.
 */
export async function recordWebActivity() {
  try {
    const location = locationFromHeaders(await headers());
    const supabase = await createClient();
    await supabase.rpc("record_activity", {
      p_platform: "web",
      p_city: location.city,
      p_region: location.region,
      p_country: location.country
    });
  } catch {
    // Activity is nice to have; the dashboard must still load.
  }
}

/** The active agency's subscription status, or null if unknown (e.g. migration not applied). */
export async function getSubscriptionStatus(orgId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("organizations").select("subscription_status").eq("id", orgId).maybeSingle();
  return (data as { subscription_status?: string } | null)?.subscription_status ?? null;
}
