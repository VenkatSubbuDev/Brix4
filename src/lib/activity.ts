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
 * Reads the request now and returns the write to run later with after(), so it never slows a page down.
 * The database writes at most every 10 minutes per user. Failures are ignored.
 */
export async function recordWebActivity(): Promise<() => Promise<void>> {
  const location = locationFromHeaders(await headers());
  const supabase = await createClient();
  return async () => {
    try {
      await supabase.rpc("record_activity", {
        p_platform: "web",
        p_city: location.city,
        p_region: location.region,
        p_country: location.country
      });
    } catch {
      // Activity is nice to have; the dashboard must still load.
    }
  };
}
