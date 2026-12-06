import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeCheck, MapPin, MessageCircle, Phone } from "lucide-react";
import { formatINR, phoneDigits, whatsappUrl } from "@/lib/format";
import { propertyLabel } from "@/lib/properties/constants";
import { createClient } from "@/lib/supabase/server";
import { Analytics, CookieSettingsButton } from "@/components/analytics";
import { InquiryForm } from "./inquiry-form";

// An agent's public site: ravi.brix4.com (rewritten here by src/proxy.ts) or brix4.com/b/ravi.
export const dynamic = "force-dynamic";

type Site = {
  org_id: string;
  name: string;
  slug: string;
  city: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  rera_agent_number: string | null;
};

type Listing = {
  id: string;
  title: string;
  property_type: string;
  listing_kind: "sale" | "rent";
  city: string;
  locality: string | null;
  price: number;
  bedrooms: number | null;
  area_sqft: number | null;
  furnishing: string | null;
  possession: string | null;
  description: string | null;
  media_urls: string[] | null;
  latitude: number | null;
  longitude: number | null;
};

async function loadSite(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_agent_site", { p_slug: slug });
  const site = (data as Site[] | null)?.[0];
  if (!site) return null;
  const { data: listings } = await supabase
    .from("properties")
    .select("id, title, property_type, listing_kind, city, locality, price, bedrooms, area_sqft, furnishing, possession, description, media_urls, latitude, longitude")
    .eq("org_id", site.org_id)
    .eq("is_public", true)
    .eq("status", "available")
    .order("updated_at", { ascending: false })
    .limit(100);
  return { site, listings: (listings ?? []) as Listing[] };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadSite(slug);
  if (!data) return { title: "Not found" };
  const where = data.site.city ? ` in ${data.site.city}` : "";
  return {
    title: `${data.site.name} — homes for sale and rent${where}`,
    description: `${data.listings.length} listings from ${data.site.name}${where}. Call or WhatsApp to visit.`
  };
}

export default async function AgentSitePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await loadSite(slug);
  if (!data) notFound();
  const { site, listings } = data;
  const contact = site.whatsapp_number || site.phone;
  const callDigits = phoneDigits(site.phone || site.whatsapp_number);
  const waFor = (text: string) => whatsappUrl(contact, text);

  return (
    <div className="min-h-screen bg-[color:var(--background)]">
      <header className="border-b border-[color:var(--border)] bg-[color:var(--card)]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div>
            <h1 className="font-heading text-xl font-semibold">{site.name}</h1>
            <p className="flex items-center gap-1 text-sm text-[color:var(--muted-foreground)]">
              {site.city ? (
                <>
                  <MapPin className="h-3.5 w-3.5" /> {site.city}
                </>
              ) : null}
              {site.rera_agent_number ? (
                <span className="ml-2 inline-flex items-center gap-1">
                  <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" /> RERA {site.rera_agent_number}
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex gap-2">
            {callDigits ? (
              <a href={`tel:+${callDigits}`} className="btn-secondary">
                <Phone className="h-4 w-4" /> Call
              </a>
            ) : null}
            {contact ? (
              <a href={waFor(`Hi ${site.name}, I'm looking for a property.`)!} target="_blank" rel="noopener noreferrer" className="btn-primary">
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </a>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-6 lg:grid-cols-[1fr_320px]">
        <section className="space-y-3">
          <h2 className="font-semibold">
            {listings.length} propert{listings.length === 1 ? "y" : "ies"} available
          </h2>
          {listings.length === 0 ? (
            <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">
              New listings are added often. Tell us what you&apos;re looking for and we&apos;ll call you.
            </p>
          ) : null}
          <ul className="grid gap-3 sm:grid-cols-2">
            {listings.map((p) => {
              const price = `${formatINR(p.price)}${p.listing_kind === "rent" ? "/month" : ""}`;
              const wa = contact ? waFor(`Hi, I'm interested in "${p.title}" (${price}). Is it available?`) : null;
              return (
                <li key={p.id} className="surface-panel flex flex-col gap-2 overflow-hidden p-4">
                  {p.media_urls?.length ? (
                    <div className="-mx-4 -mt-4 mb-1 flex snap-x snap-mandatory overflow-x-auto" aria-label={`${p.media_urls.length} photos`}>
                      {p.media_urls.map((url, i) => (
                        // eslint-disable-next-line @next/next/no-img-element -- Supabase public URLs
                        <img
                          key={url}
                          src={url}
                          alt={`${p.title}, photo ${i + 1} of ${p.media_urls!.length}`}
                          loading={i === 0 ? "eager" : "lazy"}
                          className="aspect-[4/3] w-full shrink-0 snap-center object-cover"
                        />
                      ))}
                    </div>
                  ) : null}
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold leading-snug">{p.title}</h3>
                    <span className="rounded-md bg-[color:var(--surface-muted)] px-2 py-0.5 text-xs font-medium">
                      {p.listing_kind === "rent" ? "Rent" : "Sale"}
                    </span>
                  </div>
                  <p className="font-heading text-lg font-semibold">{price}</p>
                  <p className="text-sm text-[color:var(--muted-foreground)]">
                    {[p.locality, p.city].filter(Boolean).join(", ")} · {propertyLabel("type", p.property_type)}
                    {p.bedrooms ? ` · ${p.bedrooms} BHK` : ""}
                    {p.area_sqft ? ` · ${p.area_sqft} sq ft` : ""}
                    {p.furnishing ? ` · ${propertyLabel("furnishing", p.furnishing)}` : ""}
                    {p.possession === "ready" ? " · Ready to move" : p.possession === "under_construction" ? " · Under construction" : ""}
                  </p>
                  {p.description ? <p className="line-clamp-3 text-sm">{p.description}</p> : null}
                  {p.latitude != null && p.longitude != null ? (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${p.latitude},${p.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-[color:var(--brand)]"
                    >
                      <MapPin className="h-3.5 w-3.5" /> See on map
                      {p.media_urls && p.media_urls.length > 1 ? (
                        <span className="ml-2 text-xs text-[color:var(--muted-foreground)]">Swipe for {p.media_urls.length} photos</span>
                      ) : null}
                    </a>
                  ) : p.media_urls && p.media_urls.length > 1 ? (
                    <p className="text-xs text-[color:var(--muted-foreground)]">Swipe for {p.media_urls.length} photos</p>
                  ) : null}
                  {wa ? (
                    <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-secondary mt-auto justify-center text-sm">
                      <MessageCircle className="h-4 w-4 text-emerald-600" /> Ask on WhatsApp
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="lg:sticky lg:top-4 lg:self-start">
          <InquiryForm slug={site.slug} properties={listings.map((l) => ({ id: l.id, title: l.title }))} />
        </aside>
      </main>

      <footer className="border-t border-[color:var(--border)] py-6 text-center text-xs text-[color:var(--muted-foreground)]">
        {site.name} · Site by Brix4 ·{" "}
        <a href="https://brix4.com/privacy" className="hover:text-[color:var(--foreground)]">
          Privacy
        </a>{" "}
        <CookieSettingsButton className="ml-1" />
      </footer>
      <Analytics />
    </div>
  );
}
