import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Building, Check, ChevronLeft, FileText } from "lucide-react";
import { AdVisit } from "@/components/ads/ad-visit";
import { ContactButtons } from "@/components/portal/contact-buttons";
import { ListingCard } from "@/components/portal/listing-card";
import { PortalFooter } from "@/components/portal/portal-footer";
import { priceRange } from "@/components/portal/project-card";
import { RecordProjectView } from "@/components/portal/save-buttons";
import { SignInGate } from "@/components/portal/sign-in-gate";
import { formatDate, phoneDigits, whatsappUrl } from "@/lib/format";
import { getPortalProject, listingsByIds, placeSlug, youtubeEmbed } from "@/lib/portal";
import { projectStageLabel } from "@/lib/projects/constants";
import { propertyLabel } from "@/lib/properties/constants";
import { portalUrl } from "@/lib/site";
import { getViewer } from "@/lib/viewer";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getPortalProject((await params).id);
  if (!p) return { title: "Project not found | Brix4" };
  const place = [p.locality, p.city].filter(Boolean).join(", ");
  const prices = p.unit_types.flatMap((u) => [u.price_min, u.price_max]).filter((v): v is number => !!v);
  const range = prices.length ? priceRange(Math.min(...prices), Math.max(...prices)) : null;
  const title = `${p.name}${p.builder ? ` by ${p.builder}` : ""}, ${place}${range ? ` — ${range}` : ""}`;
  return {
    title: `${title} | Brix4`,
    description: p.description?.slice(0, 160) || `${p.name} in ${place}: unit types, prices, brochure and RERA details on Brix4.`,
    alternates: { canonical: portalUrl(`/project/${p.id}`) },
    openGraph: { title, images: p.hero_image_url ? [p.hero_image_url] : undefined }
  };
}

export default async function ProjectPage({ params }: Props) {
  const p = await getPortalProject((await params).id);
  if (!p) notFound();
  const [listings, viewer] = await Promise.all([listingsByIds(p.listing_ids), getViewer()]);
  const photos = [...new Set([p.hero_image_url, ...(p.media_urls ?? [])].filter((u): u is string => !!u))];
  const call = phoneDigits(p.agency_phone || p.agency_whatsapp);
  const wa = whatsappUrl(p.agency_whatsapp, `Hi ${p.agency_name}, I'm interested in ${p.name} (seen on Brix4). ${portalUrl(`/project/${p.id}`)}`);
  const video = youtubeEmbed(p.video_url);
  const place = [p.locality, p.city].filter(Boolean).join(", ");

  const facts: [string, string][] = [
    ["Stage", projectStageLabel(p.stage)],
    p.possession_date ? ["Possession", formatDate(p.possession_date)] : null,
    p.builder ? ["Builder", p.builder] : null,
    p.rera_number ? ["RERA", p.rera_number] : null,
    p.total_units ? ["Units", p.total_units.toLocaleString("en-IN")] : null,
    p.land_acres ? ["Land", `${p.land_acres} acres`] : null
  ].filter((f): f is [string, string] => !!f);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Residence",
    name: p.name,
    url: portalUrl(`/project/${p.id}`),
    image: photos.slice(0, 5),
    address: { "@type": "PostalAddress", addressLocality: p.locality || p.city, addressRegion: p.state || undefined, addressCountry: "IN" },
    geo: p.latitude != null && p.longitude != null ? { "@type": "GeoCoordinates", latitude: p.latitude, longitude: p.longitude } : undefined
  };

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <Link href={`/projects?city=${encodeURIComponent(p.city)}`} className="inline-flex items-center gap-1 text-sm text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)]">
          <ChevronLeft className="h-4 w-4" /> New projects in {p.city}
        </Link>

        <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
          <div className="space-y-6">
            {photos.length ? (
              <div className="grid gap-2 sm:grid-cols-[2fr_1fr]">
                {/* eslint-disable-next-line @next/next/no-img-element -- Supabase public URL */}
                <img src={photos[0]} alt={p.name} className="aspect-[16/10] w-full rounded-xl object-cover" />
                <div className="hidden grid-rows-2 gap-2 sm:grid">
                  {photos.slice(1, 3).map((u) => (
                    // eslint-disable-next-line @next/next/no-img-element -- Supabase public URL
                    <img key={u} src={u} alt="" className="h-full w-full rounded-xl object-cover" />
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex aspect-[16/7] items-center justify-center rounded-xl bg-[color:var(--surface-muted)]">
                <Building className="h-12 w-12 opacity-40" />
              </div>
            )}

            <div>
              <h1 className="font-heading text-3xl font-semibold tracking-tight">{p.name}</h1>
              <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">
                {p.builder ? `${p.builder} · ` : ""}
                {p.locality ? (
                  <Link href={`/in/${placeSlug(p.city)}/${placeSlug(p.locality)}`} className="hover:underline">
                    {place}
                  </Link>
                ) : (
                  place
                )}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {facts.map(([k, v]) => (
                <div key={k} className="surface-panel">
                  <dt className="text-xs text-[color:var(--muted-foreground)]">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
            </dl>

            {p.unit_types.length ? (
              <section className="space-y-2">
                <h2 className="font-heading text-xl font-semibold">Unit types and prices</h2>
                <div className="overflow-x-auto rounded-xl border border-[color:var(--border)]">
                  <table className="w-full min-w-[480px] text-left text-sm">
                    <thead className="border-b border-[color:var(--border)] text-xs text-[color:var(--muted-foreground)]">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Configuration</th>
                        <th className="px-4 py-2.5 font-medium">Size</th>
                        <th className="px-4 py-2.5 text-right font-medium">Price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[color:var(--border)]">
                      {p.unit_types.map((u, i) => (
                        <tr key={i}>
                          <td className="px-4 py-2.5 font-medium">{u.bhk ? `${u.bhk} BHK` : "Unit"}</td>
                          <td className="px-4 py-2.5">
                            {u.area_min ? `${u.area_min.toLocaleString("en-IN")}${u.area_max && u.area_max > u.area_min ? `–${u.area_max.toLocaleString("en-IN")}` : ""} sq ft` : "—"}
                          </td>
                          <td className="px-4 py-2.5 text-right">{priceRange(u.price_min, u.price_max) ?? "On request"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : null}

            {p.description ? (
              <section className="space-y-2">
                <h2 className="font-heading text-xl font-semibold">About {p.name}</h2>
                <p className="whitespace-pre-line text-sm leading-6">{p.description}</p>
              </section>
            ) : null}

            {p.amenities.length ? (
              <section className="space-y-2">
                <h2 className="font-heading text-xl font-semibold">Amenities</h2>
                <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                  {p.amenities.map((a) => (
                    <li key={a} className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" /> {propertyLabel("amenity", a)}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {video ? (
              <section className="space-y-2">
                <h2 className="font-heading text-xl font-semibold">Video</h2>
                <iframe src={video} title={`${p.name} video`} className="aspect-video w-full rounded-xl" allowFullScreen loading="lazy" />
              </section>
            ) : null}

            {listings.length ? (
              <section className="space-y-4">
                <h2 className="font-heading text-xl font-semibold">Available homes in {p.name}</h2>
                <ul className="grid gap-4 sm:grid-cols-2">
                  {listings.map((l) => (
                    <ListingCard key={l.id} listing={l} />
                  ))}
                </ul>
              </section>
            ) : null}
          </div>

          <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
            <div className="surface-panel space-y-3">
              <p className="flex items-center gap-1.5 font-semibold">
                <BadgeCheck className={`h-4 w-4 ${p.agency_verified ? "text-emerald-600" : "text-[color:var(--muted-foreground)]"}`} /> {p.agency_name}
              </p>
              {p.agency_slug ? (
                <Link href={`/agency/${p.agency_slug}`} className="text-xs font-medium text-[color:var(--brand)]">
                  See agent profile
                </Link>
              ) : null}
              <div className="grid gap-2">
                {viewer ? (
                  <ContactButtons target={{ kind: "project", id: p.id }} who={p.agency_name} callDigits={call} whatsapp={wa} name={viewer.name} phone={viewer.phone} />
                ) : null}
                {p.brochure_url ? (
                  <a href={p.brochure_url} target="_blank" rel="noreferrer" className="btn-secondary inline-flex items-center justify-center gap-2 text-sm">
                    <FileText className="h-4 w-4" /> Brochure
                  </a>
                ) : null}
              </div>
            </div>
            {viewer ? (
              <>
                <RecordProjectView id={p.id} />
                <AdVisit path={`/project/${p.id}`} signedIn />
              </>
            ) : (
              <SignInGate next={`/project/${p.id}`} title="Sign in to see this project" text="See all photos, the brochure, RERA details and the agent's phone number." />
            )}
            {p.rera_number ? (
              <p className="text-xs text-[color:var(--muted-foreground)]">
                RERA {p.rera_number}. Check it on your state&apos;s RERA website before you pay a booking amount.
              </p>
            ) : null}
          </aside>
        </div>
      </div>
      <PortalFooter />
    </main>
  );
}
