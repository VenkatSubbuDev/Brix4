import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, ChevronLeft, Home, MapPin, MessageCircle, Phone } from "lucide-react";
import { ContactAgentForm } from "@/components/portal/contact-form";
import { PortalFooter } from "@/components/portal/portal-footer";
import { formatDate, phoneDigits, whatsappUrl } from "@/lib/format";
import { propertyLabel } from "@/lib/properties/constants";
import { getListing, listingHeadline, listingPrice } from "@/lib/portal";
import { agentSiteUrl, portalUrl } from "@/lib/site";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await getListing((await params).id);
  if (!l) return { title: "Listing not found | Brix4" };
  const place = [l.locality, l.city].filter(Boolean).join(", ");
  const title = `${listingHeadline(l)} for ${l.listing_kind === "rent" ? "rent" : "sale"} in ${place} — ${listingPrice(l)}`;
  return {
    title: `${title} | Brix4`,
    description: l.description?.slice(0, 160) || `${title}. Listed by ${l.agency_name}. Call or WhatsApp the agent directly.`,
    openGraph: { title, images: l.hero_image_url ? [l.hero_image_url] : undefined }
  };
}

export default async function ListingPage({ params }: Props) {
  const { id } = await params;
  const l = await getListing(id);
  if (!l) notFound();

  const place = [l.locality, l.city, l.state].filter(Boolean).join(", ");
  const headline = `${listingHeadline(l)}${l.project_name ? ` in ${l.project_name}` : ""}`;
  const photos = [...new Set([l.hero_image_url, ...(l.media_urls ?? [])].filter((u): u is string => !!u))];
  const link = portalUrl(`/property/${l.id}`);
  const callDigits = phoneDigits(l.agency_phone || l.agency_whatsapp);
  const wa = whatsappUrl(l.agency_whatsapp, `Hi ${l.agency_name}, I saw "${headline}" (${listingPrice(l)}) on Brix4. Is it available? ${link}`);

  const facts: [string, string][] = [
    ["Type", propertyLabel("type", l.property_type)],
    l.bedrooms ? ["Bedrooms", `${l.bedrooms} BHK`] : null,
    l.bathrooms ? ["Bathrooms", String(l.bathrooms)] : null,
    l.area_sqft ? ["Area", `${l.area_sqft.toLocaleString("en-IN")} sq ft`] : null,
    l.furnishing ? ["Furnishing", propertyLabel("furnishing", l.furnishing)] : null,
    l.possession ? ["Possession", l.possession === "ready" ? "Ready to move" : "Under construction"] : null,
    l.facing ? ["Facing", propertyLabel("facing", l.facing)] : null,
    l.floor_number != null ? ["Floor", l.floor_number === 0 ? "Ground" : String(l.floor_number)] : null,
    l.market ? ["Market", l.market === "new_project" ? "New project" : "Resale"] : null,
    l.rera_number ? ["RERA", l.rera_number] : null,
    ["Listed", formatDate(l.created_at)]
  ].filter((f): f is [string, string] => !!f);

  return (
    <main>
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <Link href={`/explore?city=${encodeURIComponent(l.city)}&kind=${l.listing_kind}`} className="inline-flex items-center gap-1 text-sm text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)]">
          <ChevronLeft className="h-4 w-4" /> More {l.listing_kind === "rent" ? "rentals" : "homes for sale"} in {l.city}
        </Link>

        <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0 space-y-6">
            {photos.length ? (
              <div className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label={`${photos.length} photos`}>
                {photos.map((url, i) => (
                  // eslint-disable-next-line @next/next/no-img-element -- Supabase public URLs
                  <img
                    key={url}
                    src={url}
                    alt={`${headline}, photo ${i + 1} of ${photos.length}`}
                    loading={i === 0 ? "eager" : "lazy"}
                    className="aspect-[4/3] w-[88%] shrink-0 snap-center rounded-xl object-cover sm:w-[70%]"
                  />
                ))}
              </div>
            ) : (
              <div className="flex aspect-[16/7] items-center justify-center rounded-xl bg-[color:var(--surface-muted)] text-[color:var(--muted-foreground)]">
                <Home className="h-12 w-12 opacity-40" />
              </div>
            )}

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--brand)]">
                For {l.listing_kind === "rent" ? "rent" : "sale"}
              </p>
              <h1 className="mt-1 font-heading text-2xl font-semibold tracking-tight sm:text-3xl">{headline}</h1>
              <p className="mt-1 font-heading text-3xl font-semibold">{listingPrice(l)}</p>
              {place ? (
                <p className="mt-2 flex items-center gap-1 text-sm text-[color:var(--muted-foreground)]">
                  <MapPin className="h-4 w-4 shrink-0" /> {place}
                  {l.latitude != null && l.longitude != null ? (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${l.latitude},${l.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-2 font-medium text-[color:var(--brand)]"
                    >
                      See on map
                    </a>
                  ) : null}
                </p>
              ) : null}
            </div>

            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-xl border border-[color:var(--border)] p-4 text-sm sm:grid-cols-3">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-[color:var(--muted-foreground)]">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>

            {l.description ? (
              <section>
                <h2 className="font-semibold">About this property</h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-6">{l.description}</p>
              </section>
            ) : null}
            <p className="text-xs text-[color:var(--muted-foreground)]">Listing title from the agent: {l.title}</p>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
            <div className="surface-panel space-y-4">
              <div>
                <p className="text-xs text-[color:var(--muted-foreground)]">Listed by</p>
                <p className="flex items-center gap-1.5 font-semibold">
                  <BadgeCheck className="h-4 w-4 text-emerald-600" /> {l.agency_name}
                </p>
                {l.agency_rera ? <p className="text-xs text-[color:var(--muted-foreground)]">Agent RERA {l.agency_rera}</p> : null}
                {l.agency_slug ? (
                  <a href={agentSiteUrl(l.agency_slug)} className="text-xs font-medium text-[color:var(--brand)]">
                    All listings from this agent
                  </a>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {callDigits ? (
                  <a href={`tel:+${callDigits}`} className="btn-secondary justify-center">
                    <Phone className="h-4 w-4" /> Call
                  </a>
                ) : null}
                {wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-primary justify-center">
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </a>
                ) : null}
              </div>
              <div className="border-t border-[color:var(--border)] pt-4">
                <h2 className="mb-2 text-sm font-semibold">Or ask for a call back</h2>
                <ContactAgentForm
                  propertyId={l.id}
                  agencyName={l.agency_name}
                  defaultMessage={`I'm interested in this ${listingHeadline(l).toLowerCase()}. Please call me.`}
                />
              </div>
            </div>
          </aside>
        </div>
      </div>
      <PortalFooter />
    </main>
  );
}
