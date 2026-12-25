import Link from "next/link";
import { BadgeCheck, Camera, Home, MapPin, ShieldCheck, UserRound } from "lucide-react";
import { availableFromLabel } from "@/lib/properties/availability";
import { propertyLabel, roomLine } from "@/lib/properties/constants";
import { listingHeadline, listingPrice, pricePerSqft, type PortalListing } from "@/lib/portal-format";
import { CompareButton, ShortlistButton } from "./save-buttons";

export function ListingCard({ listing: l, priority = false }: { listing: PortalListing; priority?: boolean }) {
  const place = [l.locality, l.city].filter(Boolean).join(", ");
  const from = availableFromLabel(l.available_from);
  const facts = [
    roomLine(l) || null,
    l.area_sqft ? `${l.area_sqft.toLocaleString("en-IN")} sq ft` : null,
    pricePerSqft(l),
    l.furnishing ? propertyLabel("furnishing", l.furnishing) : null,
    l.possession === "ready" ? "Ready to move" : l.possession === "under_construction" ? "Under construction" : null
  ].filter(Boolean);

  return (
    <li className="surface-panel group relative flex flex-col overflow-hidden p-0 transition-shadow hover:shadow-md">
      <div className="relative aspect-[4/3] bg-[color:var(--surface-muted)]">
        {l.hero_image_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- Supabase public URLs
          <img src={l.hero_image_url} alt={l.title} loading={priority ? "eager" : "lazy"} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-[color:var(--muted-foreground)]">
            <Home className="h-10 w-10 opacity-40" />
          </div>
        )}
        <span className="absolute left-2 top-2 flex gap-1">
          <span className="rounded-md bg-black/65 px-2 py-0.5 text-xs font-semibold text-white">{l.listing_kind === "rent" ? "For rent" : "For sale"}</span>
          {l.verified ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">
              <ShieldCheck className="h-3 w-3" /> Verified
            </span>
          ) : null}
          {l.featured ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-2 py-0.5 text-xs font-semibold text-amber-950">Featured</span>
          ) : null}
        </span>
        <ShortlistButton id={l.id} className="absolute right-2 top-2" />
        {l.photo_count > 1 ? (
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-xs text-white">
            <Camera className="h-3 w-3" /> {l.photo_count}
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <p className="font-heading text-xl font-semibold">{listingPrice(l)}</p>
        <h3 className="font-semibold leading-snug">
          <Link href={`/property/${l.id}`} className="line-clamp-2 after:absolute after:inset-0">
            {l.title}
          </Link>
        </h3>
        <p className="text-sm">{listingHeadline(l)}</p>
        {place ? (
          <p className="flex items-center gap-1 text-sm text-[color:var(--muted-foreground)]">
            <MapPin className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{place}</span>
          </p>
        ) : null}
        {facts.length ? <p className="text-sm text-[color:var(--muted-foreground)]">{facts.join(" · ")}</p> : null}
        {from ? <p className="text-sm font-medium text-amber-800 dark:text-amber-200">{from}</p> : null}
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          {l.posted_by === "owner" ? (
            <p className="flex min-w-0 items-center gap-1 text-xs text-[color:var(--muted-foreground)]">
              <span className="inline-flex items-center gap-1 rounded bg-sky-100 px-1.5 py-0.5 font-semibold text-sky-800 dark:bg-sky-950 dark:text-sky-200">
                <UserRound className="h-3 w-3" /> Owner
              </span>
              <span className="truncate">No brokerage</span>
            </p>
          ) : (
            <p className="flex min-w-0 items-center gap-1 text-xs text-[color:var(--muted-foreground)]">
              <BadgeCheck className={`h-3.5 w-3.5 shrink-0 ${l.agency_verified ? "text-emerald-600" : "opacity-50"}`} />
              <span className="truncate">{l.agency_name}</span>
            </p>
          )}
          <CompareButton id={l.id} />
        </div>
      </div>
    </li>
  );
}
