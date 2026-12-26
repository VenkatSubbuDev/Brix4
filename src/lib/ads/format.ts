import type { Ad, SponsoredAd } from "./queries";

/** Where a tap on an ad goes. */
export const adHref = (a: Pick<SponsoredAd, "target_kind" | "target_id" | "slug">) =>
  a.target_kind === "agency" ? `/agency/${a.slug}` : `/${a.target_kind}/${a.target_id}`;

/** What the advertiser and Brix4 staff read. A running ad past its end date has ended. */
export function adState(a: Pick<Ad, "status" | "ends_at" | "live">, now = new Date()): { label: string; tone: string; ended: boolean } {
  const grey = "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200";
  const amber = "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100";
  if (a.status === "review") return { label: "Being checked", tone: amber, ended: false };
  if (a.status === "approved") return { label: "Approved, not paid", tone: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-100", ended: false };
  if (a.status === "rejected") return { label: "Not approved", tone: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-100", ended: false };
  if (a.status === "stopped") return { label: "Stopped by Brix4", tone: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-100", ended: true };
  if (!a.ends_at || new Date(a.ends_at) <= now) return { label: "Ended", tone: grey, ended: true };
  if (!a.live) return { label: "Hidden: not on Brix4 now", tone: amber, ended: false };
  return { label: "Running", tone: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100", ended: false };
}

export const adAudience = (a: Pick<Ad, "city" | "listing_kind">) =>
  `${a.city} · ${a.listing_kind === "sale" ? "buyers" : a.listing_kind === "rent" ? "renters" : "buyers and renters"}`;
