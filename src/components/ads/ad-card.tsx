"use client";

import Link from "next/link";
import { BadgeCheck, Home, MapPin } from "lucide-react";
import { useEffect, useRef } from "react";
import { adHref } from "@/lib/ads/format";
import type { SponsoredAd } from "@/lib/ads/queries";
import { formatINR } from "@/lib/format";
import { priceUnit, propertyLabel } from "@/lib/properties/constants";
import { countAd, rememberTap } from "./ad-visit";

/** A paid ad among the results. Always labelled, and counted as seen once at least half of it is on screen. */
export function AdCard({ ad }: { ad: SponsoredAd }) {
  const ref = useRef<HTMLLIElement>(null);
  const href = adHref(ad);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        countAd("ad_seen", ad.ad_id);
      },
      { threshold: 0.5 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ad.ad_id]);

  const price = ad.price
    ? ad.target_kind === "project"
      ? `From ${formatINR(ad.price)}`
      : `${formatINR(ad.price)}${priceUnit({ listing_kind: ad.listing_kind ?? "sale", property_type: ad.property_type ?? "" })}`
    : null;
  const what =
    ad.target_kind === "agency"
      ? "Property agent"
      : ad.target_kind === "project"
        ? "New project"
        : [ad.bedrooms ? `${ad.bedrooms} BHK` : null, propertyLabel("type", ad.property_type)].filter(Boolean).join(" ");

  return (
    <li ref={ref} className="surface-panel group relative flex flex-col overflow-hidden p-0 ring-1 ring-amber-300 transition-shadow hover:shadow-md dark:ring-amber-800">
      <div className="relative aspect-[4/3] bg-[color:var(--surface-muted)]">
        {ad.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- Supabase public URLs
          <img src={ad.image_url} alt="" loading="lazy" className={`h-full w-full ${ad.target_kind === "agency" ? "object-contain p-6" : "object-cover"}`} />
        ) : (
          <div className="flex h-full items-center justify-center text-[color:var(--muted-foreground)]">
            <Home className="h-10 w-10 opacity-40" />
          </div>
        )}
        <span className="absolute left-2 top-2 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-950">Sponsored</span>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        {price ? <p className="font-heading text-xl font-semibold">{price}</p> : null}
        <h3 className="font-semibold leading-snug">
          <Link
            href={href}
            onClick={() => {
              countAd("ad_tapped", ad.ad_id);
              rememberTap(ad.ad_id, href);
            }}
            className="line-clamp-2 after:absolute after:inset-0"
          >
            {ad.title}
          </Link>
        </h3>
        <p className="text-sm">{what}</p>
        {ad.place ? (
          <p className="flex items-center gap-1 text-sm text-[color:var(--muted-foreground)]">
            <MapPin className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{ad.place}</span>
          </p>
        ) : null}
        {ad.target_kind === "agency" ? null : (
          <p className="mt-auto flex min-w-0 items-center gap-1 pt-2 text-xs text-[color:var(--muted-foreground)]">
            <BadgeCheck className="h-3.5 w-3.5 shrink-0 opacity-50" />
            <span className="truncate">Ad by {ad.agency_name}</span>
          </p>
        )}
      </div>
    </li>
  );
}
