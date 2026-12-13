import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

// Before the launch button is pressed (Admin -> Launch), the public site shows "Coming soon".
// The QA site is always open for testers.
let launched = process.env.NEXT_PUBLIC_APP_ENV === "qa" || !isSupabaseConfigured;
let checkedAt = 0;

/** True once Brix4 has been launched. Launching is one-way, so after the first "yes" this never asks again. */
export async function isSiteLaunched() {
  if (launched) return true;
  // Ask the database at most every 15 seconds per server, so the button takes effect within moments.
  if (Date.now() - checkedAt < 15_000) return false;
  checkedAt = Date.now();
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/site_launched_at`, {
      method: "POST",
      headers: { apikey: supabaseAnonKey, "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store"
    });
    if (res.ok) launched = (await res.json()) != null;
  } catch {
    // Database unreachable: stay on "Coming soon" and ask again shortly.
  }
  return launched;
}

// Pages that work before the launch: sign-in and the owner's dashboard (with the launch button), the app
// download page, privacy and terms (Google Play links to them), and Google's site-verification file.
const OPEN_BEFORE_LAUNCH = ["/coming-soon", "/login", "/dashboard", "/auth", "/join", "/api", "/app", "/privacy", "/terms"];

export function isOpenBeforeLaunch(pathname: string) {
  return pathname.startsWith("/google") || OPEN_BEFORE_LAUNCH.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
