"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

// Contact details need sign-in, so a tap is often made before the person has an account. The tapped ad is kept in this
// tab until its page opens signed in; then an enquiry can be counted for it.
const KEY = "brix4-ad";

export function countAd(fn: "ad_seen" | "ad_tapped", id: string, extra = {}) {
  createClient()
    .rpc(fn, { p_ad: id, ...extra })
    .then(() => {}, () => {});
}

export function rememberTap(id: string, path: string) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ id, path }));
  } catch {
    // Private mode: the tap still counts, only a later enquiry isn't linked to it.
  }
}

/** On the advertised page: links the tap to the account once signed in. */
export function AdVisit({ path, signedIn }: { path: string; signedIn: boolean }) {
  useEffect(() => {
    if (!signedIn) return;
    try {
      const tap = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { id: string; path: string } | null;
      if (tap?.path !== path) return;
      sessionStorage.removeItem(KEY);
      countAd("ad_tapped", tap.id, { p_count: false });
    } catch {
      // nothing to link
    }
  }, [path, signedIn]);
  return null;
}
