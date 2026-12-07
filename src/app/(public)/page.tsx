import Link from "next/link";
import { ArrowRight, BadgeCheck, Building2, MessageCircle, PhoneCall, ShieldCheck } from "lucide-react";
import { ListingCard } from "@/components/portal/listing-card";
import { PortalFooter } from "@/components/portal/portal-footer";
import { SearchBar } from "@/components/portal/search-bar";
import { LISTING_PROPERTY_TYPES } from "@/lib/properties/constants";
import { JsonLd } from "@/components/json-ld";
import { getPortalCities, parseFilters, placeSlug, searchListings } from "@/lib/portal";
import { appUrl, portalUrl } from "@/lib/site";

// brix4.com: the property portal. Brokers use the app on agent.brix4.com (see src/proxy.ts).
export const dynamic = "force-dynamic";

const TITLE = "Brix4 — Buy and rent property in India, direct from owners and agents";
const DESCRIPTION =
  "Buy or rent flats, villas, houses, plots and offices across India. Call or WhatsApp the listing agent or owner directly. Owner listings with no brokerage. Free for buyers and tenants.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: portalUrl("/") },
  openGraph: { title: TITLE, description: DESCRIPTION, url: portalUrl("/") }
};

// Tells search engines who runs the site and how to search it (the sitelinks search box).
const siteJsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Brix4",
    url: portalUrl("/"),
    logo: portalUrl("/icon.png"),
    areaServed: "IN"
  },
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Brix4",
    url: portalUrl("/"),
    inLanguage: "en-IN",
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: portalUrl("/explore?q={search_term_string}") },
      "query-input": "required name=search_term_string"
    }
  }
];

const POPULAR = ["Bengaluru", "Hyderabad", "Chennai", "Pune", "Mumbai", "Delhi", "Gurugram", "Noida", "Kolkata", "Ahmedabad"];

const promises = [
  { title: "Talk to the agent directly", description: "Call or WhatsApp the agent who listed the home. No call centres, no paid callbacks.", icon: PhoneCall },
  { title: "Listed by local agents", description: "Every home is listed by a broker who knows the area and can show it to you this week.", icon: BadgeCheck },
  { title: "Your number stays private", description: "When you ask about a home, only that agent gets your number. We never sell it.", icon: ShieldCheck }
];

export default async function PortalHomePage() {
  const [{ listings, total }, cities] = await Promise.all([searchListings(parseFilters({})), getPortalCities()]);
  const liveCities = cities.map((c) => c.city);
  const cityChips = [...liveCities.slice(0, 8), ...POPULAR.filter((c) => !liveCities.includes(c))].slice(0, 10);
  const types = LISTING_PROPERTY_TYPES.filter((t) => ["apartment", "villa", "independent_house", "plot", "commercial_office", "pg_hostel"].includes(t.value));

  return (
    <main>
      <JsonLd data={siteJsonLd} />
      <section className="border-b border-[color:var(--border)] bg-gradient-to-b from-[color:var(--surface-muted)]/70 to-transparent">
        <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-12 sm:px-6 lg:px-8 lg:pt-16">
          <h1 className="max-w-3xl text-balance font-heading text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            Find your next home. Talk straight to the agent.
          </h1>
          <p className="mt-4 max-w-2xl text-pretty text-base text-[color:var(--muted-foreground)] sm:text-lg">
            Flats, villas, plots and offices for sale and rent across India, listed by local agents you can call or WhatsApp in one tap.
          </p>
          <div className="mt-8">
            <SearchBar cities={liveCities} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {cityChips.map((c) => (
              <Link key={c} href={liveCities.includes(c) ? `/in/${placeSlug(c)}` : `/explore?city=${encodeURIComponent(c)}`} className="search-chip">
                {c}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-heading text-2xl font-semibold tracking-tight">Just listed</h2>
            <p className="text-sm text-[color:var(--muted-foreground)]">
              {total ? `${total.toLocaleString("en-IN")} listing${total === 1 ? "" : "s"} from Brix4 agents` : "New homes are being added by agents every day"}
            </p>
          </div>
          {total ? (
            <Link href="/explore" className="inline-flex items-center gap-1 text-sm font-semibold text-[color:var(--brand)]">
              See all <ArrowRight className="h-4 w-4" />
            </Link>
          ) : null}
        </div>
        {listings.length ? (
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {listings.slice(0, 8).map((l, i) => (
              <ListingCard key={l.id} listing={l} priority={i < 4} />
            ))}
          </ul>
        ) : (
          <p className="surface-panel mt-5 text-sm text-[color:var(--muted-foreground)]">
            No listings yet. Are you an agent?{" "}
            <a href={appUrl("/register")} className="font-semibold text-[color:var(--brand)]">
              List your properties free
            </a>
            .
          </p>
        )}
      </section>

      <section className="border-t border-[color:var(--border)]">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
          <h2 className="font-heading text-2xl font-semibold tracking-tight">Browse by type</h2>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {types.map((t) => (
              <Link
                key={t.value}
                href={`/explore?type=${t.value}`}
                className="surface-panel flex items-center gap-2 p-4 text-sm font-semibold hover:border-[color:var(--brand)]"
              >
                <Building2 className="h-4 w-4 text-[color:var(--brand)]" /> {t.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-[color:var(--border)] bg-[color:var(--surface-muted)]/50">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 sm:grid-cols-3 sm:px-6 lg:px-8">
          {promises.map(({ title, description, icon: Icon }) => (
            <div key={title}>
              <Icon className="h-5 w-5 text-[color:var(--brand)]" />
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-[color:var(--muted-foreground)]">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-[color:var(--border)]">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <h2 className="font-heading text-xl font-semibold">Are you a property agent?</h2>
            <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">
              List on Brix4 for free and get buyer enquiries on WhatsApp, with a CRM that reminds you who to call.
            </p>
          </div>
          <div className="flex gap-2">
            <a href={appUrl("/register")} className="btn-primary">
              <MessageCircle className="h-4 w-4" /> List properties free
            </a>
            <a href={appUrl("/")} className="btn-secondary">
              Learn more
            </a>
          </div>
        </div>
      </section>

      <PortalFooter />
    </main>
  );
}
