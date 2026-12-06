import type { Metadata } from "next";
import Link from "next/link";
import { SlidersHorizontal, X } from "lucide-react";
import { ListingCard } from "@/components/portal/listing-card";
import { PortalFooter } from "@/components/portal/portal-footer";
import { SearchBar } from "@/components/portal/search-bar";
import { formatINR } from "@/lib/format";
import { INDIA_STATES } from "@/lib/india-locations";
import { LISTING_PROPERTY_TYPES } from "@/lib/properties/constants";
import {
  BUDGETS,
  PAGE_SIZE,
  SORTS,
  describeSearch,
  filtersToQuery,
  getPortalCities,
  parseFilters,
  searchListings,
  type PortalFilters
} from "@/lib/portal";
import { appUrl } from "@/lib/site";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const f = parseFilters(await searchParams);
  const title = describeSearch(f);
  return { title: `${title} | Brix4`, description: `${title}. Call or WhatsApp local agents directly on Brix4.` };
}

export default async function ExplorePage({ searchParams }: Props) {
  const f = parseFilters(await searchParams);
  const [{ listings, total }, cities] = await Promise.all([searchListings(f), getPortalCities()]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const budgets = f.kind === "rent" ? BUDGETS.rent : BUDGETS.sale;

  // Chips for each active filter, each linking to the same search without it.
  const chips: { label: string; without: Partial<PortalFilters> }[] = [];
  if (f.kind) chips.push({ label: f.kind === "rent" ? "Rent" : "Buy", without: { kind: null } });
  if (f.state) chips.push({ label: f.state, without: { state: null } });
  if (f.city) chips.push({ label: f.city, without: { city: null } });
  if (f.q) chips.push({ label: `“${f.q}”`, without: { q: null } });
  if (f.type) chips.push({ label: LISTING_PROPERTY_TYPES.find((t) => t.value === f.type)?.label ?? f.type, without: { type: null } });
  if (f.bhk) chips.push({ label: `${f.bhk}${f.bhk === 4 ? "+" : ""} BHK`, without: { bhk: null } });
  if (f.min) chips.push({ label: `From ${formatINR(f.min)}`, without: { min: null } });
  if (f.max) chips.push({ label: `Up to ${formatINR(f.max)}`, without: { max: null } });

  return (
    <main>
      <section className="border-b border-[color:var(--border)] bg-[color:var(--surface-muted)]/40">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          <SearchBar filters={f} cities={cities.map((c) => c.city)} compact />
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[240px_1fr] lg:px-8">
        <aside>
          <details className="surface-panel" open>
            <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold">
              <SlidersHorizontal className="h-4 w-4 text-[color:var(--brand)]" /> Filters
            </summary>
            <form action="/explore" method="get" className="mt-4 space-y-4 text-sm">
              {/* Keep the search box's choices when filtering. */}
              {f.kind ? <input type="hidden" name="kind" value={f.kind} /> : null}
              {f.city ? <input type="hidden" name="city" value={f.city} /> : null}
              {f.q ? <input type="hidden" name="q" value={f.q} /> : null}
              {f.bhk ? <input type="hidden" name="bhk" value={f.bhk} /> : null}
              <label className="block space-y-1.5">
                <span className="font-medium">Property type</span>
                <select name="type" defaultValue={f.type ?? ""} className="input-field">
                  <option value="">Any type</option>
                  {LISTING_PROPERTY_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="font-medium">State</span>
                <select name="state" defaultValue={f.state ?? ""} className="input-field">
                  <option value="">All of India</option>
                  {INDIA_STATES.map((s) => (
                    <option key={s.code} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1.5">
                  <span className="font-medium">Min</span>
                  <select name="min" defaultValue={f.min ? String(f.min) : ""} className="input-field">
                    <option value="">No min</option>
                    {budgets.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="font-medium">Max</span>
                  <select name="max" defaultValue={f.max ? String(f.max) : ""} className="input-field">
                    <option value="">No max</option>
                    {budgets.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block space-y-1.5">
                <span className="font-medium">Sort</span>
                <select name="sort" defaultValue={f.sort} className="input-field">
                  {SORTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className="btn-primary w-full justify-center">
                Apply
              </button>
            </form>
          </details>
        </aside>

        <section>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{describeSearch(f)}</h1>
          <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">
            {total ? `${total.toLocaleString("en-IN")} result${total === 1 ? "" : "s"}` : "No results yet"}
            {pages > 1 ? ` · page ${f.page} of ${pages}` : ""}
          </p>
          {chips.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {chips.map((c) => (
                <Link key={c.label} href={`/explore${filtersToQuery({ ...f, ...c.without, page: 1 })}`} className="search-chip" aria-label={`Remove ${c.label}`}>
                  {c.label} <X className="h-3.5 w-3.5" />
                </Link>
              ))}
              <Link href="/explore" className="search-chip text-[color:var(--muted-foreground)]">
                Clear all
              </Link>
            </div>
          ) : null}

          {listings.length ? (
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {listings.map((l, i) => (
                <ListingCard key={l.id} listing={l} priority={i < 3} />
              ))}
            </ul>
          ) : (
            <div className="surface-panel mt-5 space-y-2 text-sm">
              <p className="font-semibold">Nothing matches yet.</p>
              <p className="text-[color:var(--muted-foreground)]">
                Try another locality, a wider budget, or{" "}
                <Link href="/explore" className="font-semibold text-[color:var(--brand)]">
                  see every listing
                </Link>
                . Agents add new homes every day.
              </p>
              <p className="text-[color:var(--muted-foreground)]">
                Are you an agent with homes here?{" "}
                <a href={appUrl("/register")} className="font-semibold text-[color:var(--brand)]">
                  List them free
                </a>
                .
              </p>
            </div>
          )}

          {pages > 1 ? (
            <nav className="mt-6 flex items-center justify-between" aria-label="Pages">
              {f.page > 1 ? (
                <Link href={`/explore${filtersToQuery({ ...f, page: f.page - 1 })}`} className="btn-secondary">
                  ← Previous
                </Link>
              ) : (
                <span />
              )}
              {f.page < pages ? (
                <Link href={`/explore${filtersToQuery({ ...f, page: f.page + 1 })}`} className="btn-secondary">
                  Next →
                </Link>
              ) : null}
            </nav>
          ) : null}
        </section>
      </div>
      <PortalFooter />
    </main>
  );
}
