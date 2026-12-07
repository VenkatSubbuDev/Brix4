import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/json-ld";
import { notFound } from "next/navigation";
import { BadgeCheck, Check, ChevronLeft, Home, LogIn, MapPin, MessageCircle, Phone, PlayCircle, ShieldCheck, Star, UserRound } from "lucide-react";
import { StartChatForm } from "@/components/chat/chat-thread";
import { BookVisitForm } from "@/components/portal/book-visit";
import { ContactAgentForm } from "@/components/portal/contact-form";
import { ListingCard } from "@/components/portal/listing-card";
import { EmiCalculator, ReportListing } from "@/components/portal/listing-tools";
import { PortalFooter } from "@/components/portal/portal-footer";
import { CompareButton, RecordView, ShortlistButton } from "@/components/portal/save-buttons";
import { formatDate, formatINR, phoneDigits, whatsappUrl } from "@/lib/format";
import { propertyLabel } from "@/lib/properties/constants";
import { getListing, nextVisitDays, listingHeadline, listingPrice, placeSlug, pricePerSqft, similarListings, youtubeEmbed } from "@/lib/portal";
import { portalUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await getListing((await params).id);
  if (!l) return { title: "Listing not found | Brix4" };
  const place = [l.locality, l.city].filter(Boolean).join(", ");
  const title = `${listingHeadline(l)} for ${l.listing_kind === "rent" ? "rent" : "sale"} in ${place} — ${listingPrice(l)}`;
  return {
    title: `${title} | Brix4`,
    description: l.description?.slice(0, 160) || `${l.title}. ${l.posted_by === "owner" ? "Listed by the owner, no brokerage." : `Listed by ${l.agency_name}. Call or WhatsApp the agent directly.`}`,
    alternates: { canonical: portalUrl(`/property/${l.id}`) },
    openGraph: { title, images: l.hero_image_url ? [l.hero_image_url] : undefined }
  };
}

export default async function ListingPage({ params }: Props) {
  const { id } = await params;
  const l = await getListing(id);
  if (!l) notFound();
  const supabase = await createClient();
  const [similar, { data: claims }] = await Promise.all([similarListings(l.id), supabase.auth.getClaims()]);
  const viewer = claims?.claims?.sub ?? null;
  const [{ data: profile }, { data: chat }] = viewer
    ? await Promise.all([
        supabase.from("profiles").select("full_name").eq("id", viewer).maybeSingle(),
        supabase.from("conversations").select("id").eq("buyer_id", viewer).eq("property_id", l.id).maybeSingle()
      ])
    : [{ data: null }, { data: null }];
  const myName = (profile?.full_name as string | undefined) ?? undefined;

  const place = [l.locality, l.city, l.state].filter(Boolean).join(", ");
  const headline = `${listingHeadline(l)}${l.project_name ? ` in ${l.project_name}` : ""}`;
  const photos = [...new Set([l.hero_image_url, ...(l.media_urls ?? [])].filter((u): u is string => !!u))];
  const link = portalUrl(`/property/${l.id}`);
  const callDigits = phoneDigits(l.agency_phone || l.agency_whatsapp);
  const wa = whatsappUrl(l.agency_whatsapp, `Hi ${l.agency_name}, I saw "${l.title}" (${listingPrice(l)}) on Brix4. Is it available? ${link}`);
  const video = youtubeEmbed(l.video_url);
  const byOwner = l.posted_by === "owner";
  // Owners' numbers come back only for signed-in visitors.
  const needsSignIn = byOwner && !l.agency_phone && !l.agency_whatsapp;
  const signInHref = `/account/login?next=${encodeURIComponent(`/property/${l.id}`)}`;
  const perSqft = pricePerSqft(l);

  const facts: [string, string][] = [
    ["Type", propertyLabel("type", l.property_type)],
    l.bedrooms ? ["Bedrooms", `${l.bedrooms} BHK`] : null,
    l.bathrooms ? ["Bathrooms", String(l.bathrooms)] : null,
    l.area_sqft ? ["Area", `${l.area_sqft.toLocaleString("en-IN")} sq ft`] : null,
    perSqft ? ["Price per sq ft", perSqft] : null,
    l.furnishing ? ["Furnishing", propertyLabel("furnishing", l.furnishing)] : null,
    l.possession ? ["Possession", l.possession === "ready" ? "Ready to move" : "Under construction"] : null,
    l.available_from ? ["Available from", formatDate(l.available_from)] : null,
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
      <RecordView id={l.id} />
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

            <ReportListing propertyId={l.id} />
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
              {needsSignIn ? (
                <a href={signInHref} className="btn-primary w-full justify-center">
                  <LogIn className="h-4 w-4" /> Sign in to see the owner&apos;s number
                </a>
              ) : null}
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
              <div className={`border-t border-[color:var(--border)] pt-4 ${needsSignIn ? "hidden" : ""}`}>
                <h2 className="mb-2 text-sm font-semibold">Ask for a call back</h2>
                <ContactAgentForm
                  propertyId={l.id}
                  agencyName={l.agency_name}
                  defaultMessage={`I'm interested in this ${listingHeadline(l).toLowerCase()}. Please call me.`}
                />
              </div>
              <details className="border-t border-[color:var(--border)] pt-4">
                <summary className="cursor-pointer text-sm font-semibold">Book a site visit</summary>
                <div className="mt-3">
                  {needsSignIn ? (
                    <a href={signInHref} className="text-sm font-medium text-[color:var(--brand)]">
                      Sign in to book a visit with the owner
                    </a>
                  ) : (
                    <BookVisitForm propertyId={l.id} days={nextVisitDays(new Date())} defaultName={myName} />
                  )}
                </div>
              </details>
              <details className="border-t border-[color:var(--border)] pt-4">
                <summary className="cursor-pointer text-sm font-semibold">Message {byOwner ? "the owner" : "the agent"}</summary>
                <div className="mt-3">
                  {chat ? (
                    <Link href={`/account/messages/${chat.id}`} className="btn-secondary w-full justify-center">
                      Open your conversation
                    </Link>
                  ) : viewer ? (
                    <StartChatForm propertyId={l.id} defaultName={myName} />
                  ) : (
                    <a href={signInHref} className="text-sm font-medium text-[color:var(--brand)]">
                      Sign in to chat here on Brix4
                    </a>
                  )}
                </div>
              </details>
            </div>
            {l.listing_kind === "sale" && l.price >= 500000 ? (
              <div className="hidden lg:block">
                <EmiCalculator price={l.price} />
              </div>
            ) : null}
          </aside>
        </div>

        {similar.length ? (
          <section className="mt-10">
            <h2 className="font-heading text-xl font-semibold">Similar homes</h2>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
