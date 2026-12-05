import Link from "next/link";
import { CalendarRange, Heart, Search, SlidersHorizontal } from "lucide-react";
import { customerProperties, exploreFilters, localityInsightCards } from "@/lib/mock-data";

export default function ExplorePage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <section>
        <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">Homes for sale and rent in Bengaluru</h1>
        <p className="mt-2 max-w-2xl text-sm text-[color:var(--muted-foreground)] sm:text-base">
          Listed by local brokers who have visited each property and checked its papers.
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <label className="flex flex-1 items-center gap-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--card)] px-3 py-2.5">
            <Search className="h-4 w-4 text-[color:var(--muted-foreground)]" />
            <input
              className="w-full bg-transparent text-sm outline-none placeholder:text-[color:var(--muted-foreground)]"
              placeholder="Locality, project or landmark"
            />
          </label>
          <button type="button" className="btn-primary justify-center">
            Search
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {exploreFilters.map((filter) => (
            <button key={filter} type="button" className="search-chip">
              {filter}
            </button>
          ))}
          <button type="button" className="search-chip">
            <SlidersHorizontal className="h-4 w-4 text-[color:var(--brand)]" />
            More filters
          </button>
        </div>
      </section>

      <section className="mt-10 grid gap-8 lg:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          <p className="text-sm text-[color:var(--muted-foreground)]">{customerProperties.length} properties</p>

          {customerProperties.map((property) => (
            <article key={property.slug} className="surface-panel overflow-hidden p-0">
              <div className="grid sm:grid-cols-[220px_1fr]">
                <div className={`relative min-h-[160px] bg-gradient-to-br ${property.imageTheme}`}>
                  <span className="absolute left-3 top-3 rounded-md bg-black/40 px-2 py-0.5 text-xs font-medium text-white">
                    {property.badge}
                  </span>
                  <button
                    type="button"
                    className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/30 text-white"
                    aria-label="Save property"
                  >
                    <Heart className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold">
                        <Link href={`/property/${property.slug}`} className="hover:text-[color:var(--brand)]">
                          {property.title}
                        </Link>
                      </h2>
                      <p className="text-sm text-[color:var(--muted-foreground)]">{property.location}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-heading text-xl font-semibold">{property.price}</p>
                      <p className="text-xs text-[color:var(--muted-foreground)]">{property.pricePerSqft}</p>
                    </div>
                  </div>

                  <p className="mt-3 text-sm text-[color:var(--muted-foreground)]">
                    {[property.beds, property.area, property.possession].join(" · ")}
                  </p>
                  <p className="mt-2 text-sm leading-6">{property.summary}</p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {property.tags.map((tag) => (
                      <span key={tag} className="status-pill">
                        {tag}
                      </span>
                    ))}
                    <span className="text-xs text-[color:var(--muted-foreground)]">Trust score {property.trustScore}/100</span>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link href={`/property/${property.slug}`} className="btn-primary">
                      View details
                    </Link>
                    <button type="button" className="btn-secondary">
                      <CalendarRange className="h-4 w-4" />
                      Book a visit
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>

        <aside>
          <section className="surface-panel">
            <h2 className="font-semibold">Price per sq.ft. by locality</h2>
            <div className="mt-4 space-y-4">
              {localityInsightCards.map((card) => (
                <div key={card.title}>
                  <p className="text-sm font-semibold">{card.title}</p>
                  <p className="text-sm text-[color:var(--brand)]">{card.priceBand}</p>
                  <p className="mt-1 text-sm leading-6 text-[color:var(--muted-foreground)]">{card.description}</p>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </section>
    </main>
  );
}
