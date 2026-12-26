import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeCheck, Globe, LogIn, MapPin, Star } from "lucide-react";
import { AdVisit } from "@/components/ads/ad-visit";
import { ContactButtons } from "@/components/portal/contact-buttons";
import { ListingCard } from "@/components/portal/listing-card";
import { ReviewForm } from "@/components/portal/listing-tools";
import { PortalFooter } from "@/components/portal/portal-footer";
import { formatDate, phoneDigits, whatsappUrl } from "@/lib/format";
import { EMPTY_FILTERS, getAgency, getAgencyReviews, searchListings } from "@/lib/portal";
import { agentSiteUrl, portalUrl } from "@/lib/site";
import { getViewer } from "@/lib/viewer";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await getAgency((await params).slug);
  if (!a) return { title: "Agent not found | Brix4" };
  const where = [a.city, a.state].filter(Boolean).join(", ");
  return {
    title: `${a.name}${where ? `, ${where}` : ""} — property agent | Brix4`,
    description: a.about?.slice(0, 160) || `${a.name} has ${a.listings} homes listed on Brix4.`,
    alternates: { canonical: portalUrl(`/agency/${a.slug}`) }
  };
}

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`h-4 w-4 ${n <= Math.round(value) ? "fill-amber-400 text-amber-400" : "text-[color:var(--border)]"}`} />
      ))}
    </span>
  );
}

export default async function AgencyPage({ params }: Props) {
  const { slug } = await params;
  const a = await getAgency(slug);
  if (!a) notFound();
  const [viewer, reviews, { listings }] = await Promise.all([getViewer(), getAgencyReviews(a.slug), searchListings({ ...EMPTY_FILTERS, sort: "newest" }, { agency: a.slug, limit: 48 })]);
  const call = phoneDigits(a.phone || a.whatsapp);
  const wa = whatsappUrl(a.whatsapp, `Hi ${a.name}, I found you on Brix4.`);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateAgent",
    name: a.name,
    url: portalUrl(`/agency/${a.slug}`),
    logo: a.logo_url || undefined,
    address: a.city ? { "@type": "PostalAddress", addressLocality: a.city, addressRegion: a.state || undefined, addressCountry: "IN" } : undefined,
    aggregateRating: a.rating && a.reviews ? { "@type": "AggregateRating", ratingValue: a.rating, reviewCount: a.reviews, bestRating: 5 } : undefined
  };

  return (
    <main>
      <AdVisit path={`/agency/${a.slug}`} signedIn={!!viewer} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <section className="surface-panel flex flex-wrap items-start gap-5">
          {a.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- Supabase public URL
            <img src={a.logo_url} alt="" className="h-20 w-20 rounded-xl border border-[color:var(--border)] object-contain" />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-[color:var(--brand)] text-3xl font-semibold text-white">{a.name.charAt(0)}</div>
          )}
          <div className="min-w-0 flex-1 space-y-1.5">
            <h1 className="flex flex-wrap items-center gap-2 font-heading text-2xl font-semibold tracking-tight">
              {a.name}
              {a.verified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <BadgeCheck className="h-3.5 w-3.5" /> Verified agent
                </span>
              ) : null}
            </h1>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[color:var(--muted-foreground)]">
              {a.city ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-4 w-4" /> {[a.city, a.state].filter(Boolean).join(", ")}
                </span>
              ) : null}
              {a.rating && a.reviews ? (
                <span className="inline-flex items-center gap-1">
                  <Stars value={a.rating} /> {a.rating} ({a.reviews} review{a.reviews === 1 ? "" : "s"})
                </span>
              ) : (
                <span>No reviews yet</span>
              )}
              <span>
                {a.listings} home{a.listings === 1 ? "" : "s"} listed · on Brix4 since {formatDate(a.member_since)}
              </span>
            </p>
            {a.rera ? <p className="text-xs text-[color:var(--muted-foreground)]">RERA {a.rera}</p> : null}
            {a.about ? <p className="max-w-3xl whitespace-pre-line pt-1 text-sm">{a.about}</p> : null}
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:flex-col">
            {viewer ? (
              <ContactButtons target={{ kind: "agency", slug: a.slug }} who={a.name} callDigits={call} whatsapp={wa} name={viewer.name} phone={viewer.phone} />
            ) : (
              <a href={`/account/login?next=${encodeURIComponent(`/agency/${a.slug}`)}`} className="btn-primary inline-flex items-center justify-center gap-2 text-sm">
                <LogIn className="h-4 w-4" /> Sign in to contact
              </a>
            )}
            <a href={agentSiteUrl(a.slug)} className="btn-secondary inline-flex items-center justify-center gap-2 text-sm">
              <Globe className="h-4 w-4" /> Website
            </a>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="font-heading text-xl font-semibold">Homes from {a.name}</h2>
          {listings.length ? (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {listings.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[color:var(--muted-foreground)]">No homes listed right now.</p>
          )}
        </section>

        <section className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <div className="space-y-3">
            <h2 className="font-heading text-xl font-semibold">Reviews</h2>
            {reviews.length ? (
              <ul className="space-y-3">
                {reviews.map((r, i) => (
                  <li key={i} className="surface-panel space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{r.reviewer}</span>
                      <Stars value={r.rating} />
                    </div>
                    {r.comment ? <p className="whitespace-pre-line text-sm">{r.comment}</p> : null}
                    <p className="text-xs text-[color:var(--muted-foreground)]">{formatDate(r.created_at)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[color:var(--muted-foreground)]">No reviews yet. Worked with {a.name}? Be the first to rate them.</p>
            )}
          </div>
          <ReviewForm slug={a.slug} agencyName={a.name} />
        </section>
      </div>
      <PortalFooter />
    </main>
  );
}
