import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { notFound } from "next/navigation";
import { BadgeCheck, Check, ChevronLeft, Home, MapPin, PlayCircle, ShieldCheck, Star, UserRound } from "lucide-react";
import { AdCard } from "@/components/ads/ad-card";
import { AdVisit } from "@/components/ads/ad-visit";
import { StartChatForm } from "@/components/chat/chat-thread";
import { BookVisitForm } from "@/components/portal/book-visit";
import { ContactButtons } from "@/components/portal/contact-buttons";
import { ContactAgentForm } from "@/components/portal/contact-form";
import { ListingCard } from "@/components/portal/listing-card";
import { NearbyPlaces } from "@/components/portal/nearby-places";
import { EmiCalculator, ReportListing } from "@/components/portal/listing-tools";
import { PortalFooter } from "@/components/portal/portal-footer";
import { CompareButton, RecordView, ShortlistButton } from "@/components/portal/save-buttons";
import { SignInGate } from "@/components/portal/sign-in-gate";
import { sponsoredFor } from "@/lib/ads/queries";
import { formatDate, formatINR, phoneDigits, whatsappUrl } from "@/lib/format";
import { availableFromLabel } from "@/lib/properties/availability";
import { propertyLabel, roomFacts } from "@/lib/properties/constants";
import { getListing, nextVisitDays, listingHeadline, listingPrice, placeSlug, pricePerSqft, similarListings, youtubeEmbed } from "@/lib/portal";
import { portalUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/viewer";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await getListing((await params).id);
  if (!l) return { title: "Listing not found | Brix4" };
  const place = [l.locality, l.city].filter(Boolean).join(", ");
  const title = `${listingHeadline(l)} for ${l.listing_kind === "rent" ? "rent" : "sale"} in ${place} — ${listingPrice(l)}`;
  return {
    title: `${title} | Brix4`,
    description: l.description?.slice(0, 160) || `${l.title}. ${l.posted_by === "owner" ? "Listed by the owner, no brokerage." : `Listed by ${l.agency_name}. See photos and contact the agent on Brix4.`}`,
    alternates: { canonical: portalUrl(`/property/${l.id}`) },
    openGraph: { title, images: l.hero_image_url ? [l.hero_image_url] : undefined }
  };
}

export default async function ListingPage({ params }: Props) {
  const { id } = await params;
  const l = await getListing(id);
  if (!l) notFound();
  // Signed out, the database returns only the preview fields (migration 20261226000000), so most sections below are empty.
  const [similar, viewer, ad] = await Promise.all([similarListings(l.id), getViewer(), sponsoredFor({ city: l.city, kind: l.listing_kind }, l.id)]);
  const { data: chat } = viewer
    ? await (await createClient()).from("conversations").select("id").eq("buyer_id", viewer.id).eq("property_id", l.id).maybeSingle()
    : { data: null };

  const place = [l.locality, l.city, l.state].filter(Boolean).join(", ");
  const headline = `${listingHeadline(l)}${l.project_name ? ` in ${l.project_name}` : ""}`;
  const photos = [...new Set([l.hero_image_url, ...(l.media_urls ?? [])].filter((u): u is string => !!u))];
  const link = portalUrl(`/property/${l.id}`);
  const callDigits = phoneDigits(l.agency_phone || l.agency_whatsapp);
  const wa = whatsappUrl(l.agency_whatsapp, `Hi ${l.agency_name}, I saw "${l.title}" (${listingPrice(l)}) on Brix4. Is it available? ${link}`);
  const video = youtubeEmbed(l.video_url);
  const byOwner = l.posted_by === "owner";
  const perSqft = pricePerSqft(l);

  const facts: [string, string][] = [
    ["Type", propertyLabel("type", l.property_type)],
    ...roomFacts(l),
    l.bedrooms ? ["Bedrooms", `${l.bedrooms} BHK`] : null,
    l.bathrooms ? ["Bathrooms", String(l.bathrooms)] : null,
    l.area_sqft ? ["Area", `${l.area_sqft.toLocaleString("en-IN")} sq ft`] : null,
    perSqft ? ["Price per sq ft", perSqft] : null,
    l.furnishing ? ["Furnishing", propertyLabel("furnishing", l.furnishing)] : null,
    l.possession ? ["Possession", l.possession === "ready" ? "Ready to move" : "Under construction"] : null,
    availableFromLabel(l.available_from) ? ["Available from", formatDate(l.available_from)] : null,
    l.deposit ? ["Deposit", formatINR(l.deposit)] : null,
    l.maintenance_monthly ? ["Maintenance", `${formatINR(l.maintenance_monthly)}/month`] : null,
    l.parking ? ["Parking", propertyLabel("parking", l.parking)] : null,
    l.pets_allowed != null ? ["Pets", l.pets_allowed ? "Allowed" : "Not allowed"] : null,
    l.facing ? ["Facing", propertyLabel("facing", l.facing)] : null,
    l.floor_number != null ? ["Floor", l.floor_number === 0 ? "Ground" : String(l.floor_number)] : null,
    l.market ? ["Market", l.market === "new_project" ? "New project" : "Resale"] : null,
    l.rera_number ? ["RERA", l.rera_number] : null,
    ["Listed", formatDate(l.created_at)]
  ].filter((f): f is [string, string] => !!f);

  // What Google reads to show the listing in search results.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: l.title,
    url: link,
    datePosted: l.created_at,
    image: photos.slice(0, 5),
    description: l.description ?? headline,
    offers: { "@type": "Offer", price: l.price, priceCurrency: "INR", businessFunction: l.listing_kind === "rent" ? "LeaseOut" : "Sell" },
    about: {
      "@type": l.property_type === "apartment" ? "Apartment" : l.property_type === "villa" || l.property_type === "independent_house" ? "House" : "Place",
      numberOfRooms: l.bedrooms ?? undefined,
      floorSize: l.area_sqft ? { "@type": "QuantitativeValue", value: l.area_sqft, unitCode: "FTK" } : undefined,
      address: { "@type": "PostalAddress", addressLocality: l.locality ?? l.city, addressRegion: l.state ?? undefined, addressCountry: "IN" },
      geo: l.latitude != null ? { "@type": "GeoCoordinates", latitude: l.latitude, longitude: l.longitude } : undefined
    },
    seller: byOwner ? { "@type": "Person", name: l.agency_name } : { "@type": "RealEstateAgent", name: l.agency_name }
  };

  return (
    <main>
      <JsonLd
        data={[
          jsonLd,
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { name: "Brix4", path: "/" },
              { name: l.city, path: `/in/${placeSlug(l.city)}` },
              ...(l.locality ? [{ name: l.locality, path: `/in/${placeSlug(l.city)}/${placeSlug(l.locality)}` }] : []),
              { name: l.title, path: `/property/${l.id}` }
            ].map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: portalUrl(c.path) }))
          }
        ]}
      />
      <RecordView id={l.id} signedIn={!!viewer} />
      <AdVisit path={`/property/${l.id}`} signedIn={!!viewer} />
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <nav className="flex flex-wrap items-center gap-1 text-sm text-[color:var(--muted-foreground)]" aria-label="Breadcrumb">
          <Link href={`/in/${placeSlug(l.city)}`} className="inline-flex items-center gap-1 hover:text-[color:var(--foreground)]">
            <ChevronLeft className="h-4 w-4" /> {l.city}
          </Link>
          {l.locality ? (
            <>
              <span>/</span>
              <Link href={`/in/${placeSlug(l.city)}/${placeSlug(l.locality)}`} className="hover:text-[color:var(--foreground)]">
                {l.locality}
              </Link>
            </>
          ) : null}
        </nav>

        <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0 space-y-6">
            <div className="relative">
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
              <ShortlistButton id={l.id} className="absolute right-2 top-2" />
            </div>

            <div>
              <p className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[color:var(--brand)]">
                For {l.listing_kind === "rent" ? "rent" : "sale"}
                {l.verified ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 normal-case tracking-normal text-white">
                    <ShieldCheck className="h-3 w-3" /> Verified by Brix4
                  </span>
                ) : null}
                {l.featured ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-2 py-0.5 normal-case tracking-normal text-amber-950">Featured</span>
                ) : null}
                {byOwner ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-2 py-0.5 normal-case tracking-normal text-sky-800 dark:bg-sky-950 dark:text-sky-200">
                    <UserRound className="h-3 w-3" /> Owner listing
                  </span>
                ) : null}
              </p>
              <h1 className="mt-1 font-heading text-2xl font-semibold tracking-tight sm:text-3xl">{l.title}</h1>
              <p className="text-sm text-[color:var(--muted-foreground)]">{headline}</p>
              {availableFromLabel(l.available_from) ? (
                <p className="mt-1 text-sm font-medium text-amber-800 dark:text-amber-200">{availableFromLabel(l.available_from)}</p>
              ) : null}
              <p className="mt-1 font-heading text-3xl font-semibold">
                {listingPrice(l)}
                {perSqft ? <span className="ml-2 text-sm font-normal text-[color:var(--muted-foreground)]">{perSqft}</span> : null}
              </p>
              {place ? (
                <p className="mt-2 flex flex-wrap items-center gap-1 text-sm text-[color:var(--muted-foreground)]">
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
              <div className="mt-3">
                <CompareButton id={l.id} />
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-xl border border-[color:var(--border)] p-4 text-sm sm:grid-cols-3">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-[color:var(--muted-foreground)]">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>

            {l.amenities?.length ? (
              <section>
                <h2 className="font-semibold">Amenities</h2>
                <ul className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                  {l.amenities.map((a) => (
                    <li key={a} className="flex items-center gap-1.5">
                      <Check className="h-4 w-4 text-emerald-600" /> {propertyLabel("amenity", a)}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {/* Signed-in visitors only, so search engines don't use up the free map service. */}
            {viewer ? (
              <Suspense fallback={<p className="text-sm text-[color:var(--muted-foreground)]">Finding metro, schools and hospitals nearby…</p>}>
                <NearbyPlaces listing={l} />
              </Suspense>
            ) : null}

            {l.description ? (
              <section>
                <h2 className="font-semibold">About this property</h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-6">{l.description}</p>
              </section>
            ) : null}

            {video ? (
              <section>
                <h2 className="font-semibold">Video tour</h2>
                <iframe
                  src={video}
                  title={`Video tour of ${l.title}`}
                  loading="lazy"
                  allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="mt-2 aspect-video w-full rounded-xl border-0"
                />
              </section>
            ) : l.video_url ? (
              <a href={l.video_url} target="_blank" rel="noopener noreferrer nofollow" className="btn-secondary w-fit">
                <PlayCircle className="h-4 w-4" /> Watch the video tour
              </a>
            ) : null}

            {l.floor_plan_url ? (
              <section>
                <h2 className="font-semibold">Floor plan</h2>
                {/* eslint-disable-next-line @next/next/no-img-element -- Supabase public URL */}
                <img src={l.floor_plan_url} alt={`Floor plan of ${l.title}`} loading="lazy" className="mt-2 w-full rounded-xl border border-[color:var(--border)] bg-white object-contain" />
              </section>
            ) : null}

            {l.listing_kind === "sale" && l.price >= 500000 ? (
              <div className="lg:hidden">
                <EmiCalculator price={l.price} />
              </div>
            ) : null}

            {viewer ? <ReportListing propertyId={l.id} /> : null}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
            <div className="surface-panel space-y-4">
              {byOwner ? (
                <div>
                  <p className="text-xs text-[color:var(--muted-foreground)]">Listed by the owner</p>
                  <p className="flex items-center gap-1.5 font-semibold">
                    <UserRound className="h-4 w-4 text-sky-700 dark:text-sky-300" /> {l.agency_name}
                  </p>
                  <p className="text-xs text-[color:var(--muted-foreground)]">No brokerage. Visit the property before you pay anything.</p>
                </div>
              ) : (
                <div>
                  <p className="text-xs text-[color:var(--muted-foreground)]">Listed by</p>
                  <p className="flex items-center gap-1.5 font-semibold">
                    <BadgeCheck className={`h-4 w-4 ${l.agency_verified ? "text-emerald-600" : "text-[color:var(--muted-foreground)]"}`} /> {l.agency_name}
                    {l.agency_verified ? <span className="text-xs font-normal text-emerald-700 dark:text-emerald-300">Verified agent</span> : null}
                  </p>
                  {l.agency_reviews ? (
                    <p className="flex items-center gap-1 text-xs">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {l.agency_rating} · {l.agency_reviews} review{l.agency_reviews === 1 ? "" : "s"}
                    </p>
                  ) : null}
                  {l.agency_rera ? <p className="text-xs text-[color:var(--muted-foreground)]">Agent RERA {l.agency_rera}</p> : null}
                  {l.agency_slug ? (
                    <Link href={`/agency/${l.agency_slug}`} className="text-xs font-medium text-[color:var(--brand)]">
                      Agent profile and all listings
                    </Link>
                  ) : null}
                </div>
              )}
              {viewer ? (
                <>
                  <ContactButtons target={{ kind: "property", id: l.id }} who={byOwner ? "the owner" : l.agency_name} callDigits={callDigits} whatsapp={wa} name={viewer.name} phone={viewer.phone} />
                  <div className="border-t border-[color:var(--border)] pt-4">
                    <h2 className="mb-2 text-sm font-semibold">Ask for a call back</h2>
                    <ContactAgentForm
                      propertyId={l.id}
                      agencyName={l.agency_name}
                      defaultMessage={`I'm interested in this ${listingHeadline(l).toLowerCase()}. Please call me.`}
                      name={viewer.name}
                      phone={viewer.phone}
                    />
                  </div>
                  <details className="border-t border-[color:var(--border)] pt-4">
                    <summary className="cursor-pointer text-sm font-semibold">Book a site visit</summary>
                    <div className="mt-3">
                      <BookVisitForm propertyId={l.id} days={nextVisitDays(new Date())} defaultName={viewer.name} defaultPhone={viewer.phone} />
                    </div>
                  </details>
                  <details className="border-t border-[color:var(--border)] pt-4">
                    <summary className="cursor-pointer text-sm font-semibold">Message {byOwner ? "the owner" : "the agent"}</summary>
                    <div className="mt-3">
                      {chat ? (
                        <Link href={`/account/messages/${chat.id}`} className="btn-secondary w-full justify-center">
                          Open your conversation
                        </Link>
                      ) : (
                        <StartChatForm propertyId={l.id} defaultName={viewer.name} defaultPhone={viewer.phone} />
                      )}
                    </div>
                  </details>
                </>
              ) : null}
            </div>
            {viewer ? null : (
              <SignInGate
                next={`/property/${l.id}`}
                title="Sign in to see this property"
                text={`See all photos, the full details and the ${byOwner ? "owner" : "agent"}'s phone number.`}
              />
            )}
            {l.listing_kind === "sale" && l.price >= 500000 ? (
              <div className="hidden lg:block">
                <EmiCalculator price={l.price} />
              </div>
            ) : null}
          </aside>
        </div>

        {similar.length || ad ? (
          <section className="mt-10">
            <h2 className="font-heading text-xl font-semibold">{similar.length ? "Similar homes" : "You may also like"}</h2>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {ad && !similar.some((s) => s.id === ad.target_id) ? <AdCard ad={ad} /> : null}
              {similar.map((s) => (
                <ListingCard key={s.id} listing={s} />
              ))}
            </ul>
          </section>
        ) : null}
      </div>
      <PortalFooter />
    </main>
  );
}
