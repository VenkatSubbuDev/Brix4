import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, CheckCircle2, ChevronLeft, Heart, MapPinned, ShieldCheck } from "lucide-react";
import { customerProperties } from "@/lib/mock-data";

export function generateStaticParams() {
  return customerProperties.map((property) => ({
    slug: property.slug
  }));
}

export default async function PropertyDetailsPage({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const property = customerProperties.find((item) => item.slug === slug);

  if (!property) {
    notFound();
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <Link href="/explore" className="inline-flex items-center gap-1 text-sm font-medium text-[color:var(--brand)]">
        <ChevronLeft className="h-4 w-4" />
        All properties
      </Link>

      <section className="mt-4 grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <div className={`relative h-64 overflow-hidden rounded-xl bg-gradient-to-br ${property.imageTheme} sm:h-80`}>
            <span className="absolute left-4 top-4 rounded-md bg-black/40 px-2 py-0.5 text-xs font-medium text-white">
              {property.badge}
            </span>
            <button
              type="button"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-black/30 text-white"
              aria-label="Save property"
            >
              <Heart className="h-4 w-4" />
            </button>
          </div>

          <div>
            <h1 className="font-heading text-3xl font-semibold tracking-tight">{property.title}</h1>
            <p className="mt-1 text-[color:var(--muted-foreground)]">{property.location}</p>
            <p className="mt-4 leading-7">{property.summary}</p>
          </div>

          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[color:var(--border)] bg-[color:var(--border)] sm:grid-cols-4">
            {[
              ["Configuration", property.beds],
              ["Details", property.baths],
              ["Area", property.area],
              ["Possession", property.possession]
            ].map(([label, value]) => (
              <div key={label} className="bg-[color:var(--card)] px-4 py-3">
                <dt className="text-xs text-[color:var(--muted-foreground)]">{label}</dt>
                <dd className="mt-0.5 text-sm font-semibold">{value}</dd>
              </div>
            ))}
          </dl>

          <section>
            <h2 className="font-semibold">Why buyers like it</h2>
            <ul className="mt-3 space-y-2">
              {property.matchReasons.map((reason) => (
                <li key={reason} className="flex gap-2 text-sm">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--brand)]" />
                  {reason}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="flex items-center gap-2 font-semibold">
              <MapPinned className="h-4 w-4 text-[color:var(--brand)]" />
              About the locality
            </h2>
            <dl className="mt-3 space-y-3 text-sm">
              {[
                ["Getting around", property.locality.commute],
                ["Nearby", property.locality.lifestyle],
                ["Resale and investment", property.locality.investment]
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="font-medium">{label}</dt>
                  <dd className="text-[color:var(--muted-foreground)]">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <h2 className="font-semibold">Amenities</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {property.amenities.map((amenity) => (
                <span key={amenity} className="search-chip">
                  {amenity}
                </span>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="surface-panel">
            <p className="font-heading text-3xl font-semibold">{property.price}</p>
            <p className="text-sm text-[color:var(--muted-foreground)]">{property.pricePerSqft}</p>

            <div className="mt-5 space-y-2">
              <button type="button" className="btn-primary w-full justify-center">
                Request a call back
              </button>
              <button type="button" className="btn-secondary w-full justify-center">
                <CalendarDays className="h-4 w-4" />
                Book a site visit
              </button>
              <button type="button" className="btn-secondary w-full justify-center">
                Get details on WhatsApp
              </button>
            </div>
          </section>

          <section className="surface-panel">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-semibold">
                <ShieldCheck className="h-4 w-4 text-[color:var(--brand)]" />
                What the broker checked
              </h2>
              <span className="text-sm font-semibold">{property.trustScore}/100</span>
            </div>
            <p className="mt-2 text-sm text-[color:var(--muted-foreground)]">{property.assurance}</p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-[color:var(--muted-foreground)]">Developer</dt>
                <dd className="text-right font-medium">{property.developer}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[color:var(--muted-foreground)]">RERA no.</dt>
                <dd className="break-all text-right font-medium">{property.rera}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </section>
    </main>
  );
}
