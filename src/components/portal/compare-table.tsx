"use client";

import Link from "next/link";
import { Check, Home, X } from "lucide-react";
import { propertyLabel, roomFacts } from "@/lib/properties/constants";
import { listingHeadline, listingPrice, pricePerSqft, type PortalListing } from "@/lib/portal-format";
import { saved, useSaved } from "./saved";
import { useListings } from "./saved-lists";

const ROWS: [string, (l: PortalListing) => string | null][] = [
  ["Price", (l) => listingPrice(l)],
  ["Price per sq ft", (l) => pricePerSqft(l)],
  ["Type", (l) => listingHeadline(l)],
  ["Area", (l) => (l.area_sqft ? `${l.area_sqft.toLocaleString("en-IN")} sq ft` : null)],
  ["Bathrooms", (l) => (l.bathrooms ? String(l.bathrooms) : null)],
  ["Furnishing", (l) => (l.furnishing ? propertyLabel("furnishing", l.furnishing) : null)],
  ["Possession", (l) => (l.possession === "ready" ? "Ready to move" : l.possession === "under_construction" ? "Under construction" : null)],
  ...["For", "Rooms", "Meals"].map((k): [string, (l: PortalListing) => string | null] => [k, (l) => roomFacts(l).find((f) => f[0] === k)?.[1] ?? null]),
  ["Location", (l) => [l.locality, l.city].filter(Boolean).join(", ")],
  ["Project", (l) => l.project_name],
  ["Verified", (l) => (l.verified ? "Yes" : "No")],
  ["Agent", (l) => `${l.agency_name}${l.agency_verified ? " (verified)" : ""}`]
];

export function CompareTable() {
  const { compare } = useSaved();
  const { listings, loading } = useListings(compare);
  if (!compare.length) {
    return (
      <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">
        Tap “Compare” on up to four homes to see them side by side.{" "}
        <Link href="/explore" className="font-semibold text-[color:var(--brand)]">
          Find homes
        </Link>
      </p>
    );
  }
  if (loading) return <p className="text-sm text-[color:var(--muted-foreground)]">Loading…</p>;
  const amenities = [...new Set(listings.flatMap((l) => l.amenities ?? []))];

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-xl border border-[color:var(--border)]">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="align-top">
              <th className="w-36 p-3 text-left text-xs font-medium text-[color:var(--muted-foreground)]" />
              {listings.map((l) => (
                <th key={l.id} className="p-3 text-left font-normal">
                  <div className="relative">
                    {l.hero_image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element -- Supabase public URL
                      <img src={l.hero_image_url} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />
                    ) : (
                      <div className="flex aspect-[4/3] items-center justify-center rounded-lg bg-[color:var(--surface-muted)]">
                        <Home className="h-8 w-8 opacity-40" />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => saved.toggleCompare(l.id)}
                      aria-label={`Remove ${l.title} from compare`}
                      className="absolute right-1 top-1 rounded-full bg-white/90 p-1 text-slate-700 shadow"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <Link href={`/property/${l.id}`} className="mt-2 line-clamp-2 block font-semibold hover:underline">
                    {l.title}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[color:var(--border)]">
            {ROWS.filter(([label, get]) => !["For", "Rooms", "Meals"].includes(label) || listings.some(get)).map(([label, get]) => (
              <tr key={label}>
                <th scope="row" className="p-3 text-left text-xs font-medium text-[color:var(--muted-foreground)]">
                  {label}
                </th>
                {listings.map((l) => (
                  <td key={l.id} className="p-3">
                    {get(l) || "—"}
                  </td>
                ))}
              </tr>
            ))}
            {amenities.map((a) => (
              <tr key={a}>
                <th scope="row" className="p-3 text-left text-xs font-medium text-[color:var(--muted-foreground)]">
                  {propertyLabel("amenity", a)}
                </th>
                {listings.map((l) => (
                  <td key={l.id} className="p-3">
                    {l.amenities?.includes(a) ? <Check className="h-4 w-4 text-emerald-600" aria-label="Yes" /> : <span className="text-[color:var(--muted-foreground)]">—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" onClick={saved.clearCompare} className="text-xs text-[color:var(--muted-foreground)] hover:underline">
        Clear compare list
      </button>
    </div>
  );
}
