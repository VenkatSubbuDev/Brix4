import Link from "next/link";
import { BadgeCheck, Camera, Home, MapPin } from "lucide-react";
import { propertyLabel } from "@/lib/properties/constants";
import { listingHeadline, listingPrice, type PortalListing } from "@/lib/portal";

export function ListingCard({ listing: l, priority = false }: { listing: PortalListing; priority?: boolean }) {
  const place = [l.locality, l.city].filter(Boolean).join(", ");
  const facts = [
    l.area_sqft ? `${l.area_sqft.toLocaleString("en-IN")} sq ft` : null,
    l.furnishing ? propertyLabel("furnishing", l.furnishing) : null,
    l.possession === "ready" ? "Ready to move" : l.possession === "under_construction" ? "Under construction" : null
  ].filter(Boolean);

  return (
    <li className="surface-panel group relative flex flex-col overflow-hidden p-0 transition-shadow hover:shadow-md">
      <div className="relative aspect-[4/3] bg-[color:var(--surface-muted)]">
        {l.hero_image_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- Supabase public URLs
          <img
            src={l.hero_image_url}
            alt={l.title}
            loading={priority ? "eager" : "lazy"}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-[color:var(--muted-foreground)]">
            <Home className="h-10 w-10 opacity-40" />
          </div>
        )}
        <span className="absolute left-2 top-2 rounded-md bg-black/65 px-2 py-0.5 text-xs font-semibold text-white">
          {l.listing_kind === "rent" ? "For rent" : "For sale"}
        </span>
        {l.photo_count > 1 ? (
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-xs text-white">
            <Camera className="h-3 w-3" /> {l.photo_count}
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <p className="font-heading text-xl font-semibold">{listingPrice(l)}</p>
        <h3 className="font-semibold leading-snug">
          <Link href={`/property/${l.id}`} className="after:absolute after:inset-0">
            {listingHeadline(l)}
            {l.project_name ? ` in ${l.project_name}` : ""}
          </Link>
        </h3>
        {place ? (
          <p className="flex items-center gap-1 text-sm text-[color:var(--muted-foreground)]">
            <MapPin className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{place}</span>
          </p>
        ) : null}
        {facts.length ? <p className="text-sm text-[color:var(--muted-foreground)]">{facts.join(" · ")}</p> : null}
        <p className="mt-auto flex items-center gap-1 pt-2 text-xs text-[color:var(--muted-foreground)]">
          <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" /> {l.agency_name}
        </p>
      </div>
    </li>
  );
}
