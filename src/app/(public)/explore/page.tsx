import type { Metadata } from "next";
import Link from "next/link";
import { List, Map as MapIcon, SlidersHorizontal, X } from "lucide-react";
import { AdCard } from "@/components/ads/ad-card";
import { ListingCard } from "@/components/portal/listing-card";
import { ListingsMap, type MapPin } from "@/components/portal/listings-map";
import { PortalFooter } from "@/components/portal/portal-footer";
import { SaveSearchButton } from "@/components/portal/save-buttons";
import { SearchBar } from "@/components/portal/search-bar";
import { sponsoredFor } from "@/lib/ads/queries";
import { formatINR } from "@/lib/format";
import { INDIA_STATES } from "@/lib/india-locations";
import { MOVE_IN } from "@/lib/properties/availability";
import { AMENITIES, FURNISHING, PG_FOR, ROOM_SHARING, SEARCH_PROPERTY_TYPES, isSharedLiving, propertyLabel } from "@/lib/properties/constants";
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
import { appUrl, portalUrl } from "@/lib/site";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// Amenities shown as filters; the rest are on listing pages.
const FILTER_AMENITIES = ["lift", "power_backup", "security", "gated", "gym", "pool", "clubhouse", "park", "ev_charging", "visitor_parking"];

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = await searchParams;
  const f = parseFilters(params);
  const title = describeSearch(f);
  // Only searches people type into Google (place, buy/rent, type, BHK, owner) are indexed. Price ranges, free text,
  // ticked extras, sort orders and the map view would make endless near-copies, so they stay out of the index.
  const narrow = !!(f.q || f.min || f.max || f.furnishing || f.possession || f.amenities.length || f.verified || f.photos || f.pets || f.pgFor || f.sharing || f.meals || f.moveIn);
  const index = !narrow && f.sort === "newest" && params.view !== "map";
  return {
    title: `${title} | Brix4`,
    description: `${title}. Call or WhatsApp the agent or owner directly on Brix4. Free for buyers and tenants.`,
    alternates: { canonical: portalUrl(`/explore${filtersToQuery({ ...f, sort: "newest" })}`) },
    robots: index ? undefined : { index: false, follow: true }
  };
}

export default async function ExplorePage({ searchParams }: Props) {
  const params = await searchParams;
  const f = parseFilters(params);
  const view = params.view === "map" ? "map" : "list";
  const [{ listings, total }, cities, ad] = await Promise.all([
    searchListings(view === "map" ? { ...f, page: 1 } : f, { limit: view === "map" ? 200 : PAGE_SIZE }),
    getPortalCities(),
    view === "list" ? sponsoredFor(f) : null
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const budgets = f.kind === "rent" ? BUDGETS.rent : BUDGETS.sale;
  const query = filtersToQuery({ ...f, page: 1 });
  const pins: MapPin[] = listings
    .filter((l) => l.latitude != null && l.longitude != null)
    .map((l) => ({
      id: l.id,
      lat: l.latitude!,
      lng: l.longitude!,
      price: l.price,
      kind: l.listing_kind,
      title: l.title,
      place: [l.locality, l.city].filter(Boolean).join(", "),
      image: l.hero_image_url
    }));

  // Chips for each active filter, each linking to the same search without it.
  const chips: { label: string; without: Partial<PortalFilters> }[] = [];
  if (f.kind) chips.push({ label: f.kind === "rent" ? "Rent" : "Buy", without: { kind: null } });
  if (f.state) chips.push({ label: f.state, without: { state: null } });
  if (f.city) chips.push({ label: f.city, without: { city: null } });
  if (f.locality) chips.push({ label: f.locality, without: { locality: null } });
  if (f.q) chips.push({ label: `“${f.q}”`, without: { q: null } });
  if (f.type) chips.push({ label: SEARCH_PROPERTY_TYPES.find((t) => t.value === f.type)?.label ?? f.type, without: { type: null, pgFor: null, sharing: null, meals: false } });
  if (f.bhk) chips.push({ label: `${f.bhk}${f.bhk === 4 ? "+" : ""} BHK`, without: { bhk: null } });
  if (f.min) chips.push({ label: `From ${formatINR(f.min)}`, without: { min: null } });
  if (f.max) chips.push({ label: `Up to ${formatINR(f.max)}`, without: { max: null } });
  if (f.furnishing) chips.push({ label: propertyLabel("furnishing", f.furnishing), without: { furnishing: null } });
  if (f.possession) chips.push({ label: f.possession === "ready" ? "Ready to move" : "Under construction", without: { possession: null } });
  for (const a of f.amenities) chips.push({ label: propertyLabel("amenity", a), without: { amenities: f.amenities.filter((x) => x !== a) } });
  if (f.verified) chips.push({ label: "Verified", without: { verified: false } });
  if (f.photos) chips.push({ label: "With photos", without: { photos: false } });
  if (f.pets) chips.push({ label: "Pets allowed", without: { pets: false } });
  if (f.postedBy) chips.push({ label: f.postedBy === "owner" ? "By owners" : "By agents", without: { postedBy: null } });
  if (f.pgFor) chips.push({ label: `For ${f.pgFor}`, without: { pgFor: null } });
  if (f.sharing) chips.push({ label: ROOM_SHARING.find((s) => s.value === f.sharing)!.label, without: { sharing: null } });
  if (f.meals) chips.push({ label: "Meals included", without: { meals: false } });
  if (f.moveIn) chips.push({ label: MOVE_IN.find((m) => m.value === f.moveIn)!.label, without: { moveIn: null } });
  const viewQuery = (v: string) => {
    const q = filtersToQuery({ ...f, page: 1 });
    return v === "map" ? `${q ? `${q}&` : "?"}view=map` : q;
  };

  return (
    <main>
      <section className="border-b border-[color:var(--border)] bg-[color:var(--surface-muted)]/40">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          <SearchBar filters={f} cities={cities.map((c) => c.city)} compact />
        </div>
      </section>

      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[250px_1fr] lg:px-8">
        <aside>
          <details className="surface-panel" open>
            <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold">
              <SlidersHorizontal className="h-4 w-4 text-[color:var(--brand)]" /> Filters
            </summary>
            <form action="/explore" method="get" className="mt-4 space-y-4 text-sm">
              {/* Keep the search box's choices when filtering. */}
              {f.kind ? <input type="hidden" name="kind" value={f.kind} /> : null}
              {f.city ? <input type="hidden" name="city" value={f.city} /> : null}
              {f.locality ? <input type="hidden" name="locality" value={f.locality} /> : null}
              {f.q ? <input type="hidden" name="q" value={f.q} /> : null}
              {f.bhk ? <input type="hidden" name="bhk" value={f.bhk} /> : null}
              {view === "map" ? <input type="hidden" name="view" value="map" /> : null}
              <label className="block space-y-1.5">
                <span className="font-medium">Property type</span>
                <select name="type" defaultValue={f.type ?? ""} className="input-field">
                  <option value="">Any type</option>
                  {SEARCH_PROPERTY_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
              {isSharedLiving(f.type) ? (
                <>
                  <label className="block space-y-1.5">
                    <span className="font-medium">Who it&apos;s for</span>
                    <select name="for" defaultValue={f.pgFor ?? ""} className="input-field">
                      <option value="">Any</option>
                      {PG_FOR.filter((o) => o.value !== "any").map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.value === "men" ? "Men" : "Women"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="font-medium">Room</span>
                    <select name="sharing" defaultValue={f.sharing ?? ""} className="input-field">
                      <option value="">Any</option>
                      {ROOM_SHARING.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="meals" value="1" defaultChecked={f.meals} /> Meals included
                  </label>
                </>
              ) : null}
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
                <span className="font-medium">Furnishing</span>
                <select name="furnishing" defaultValue={f.furnishing ?? ""} className="input-field">
                  <option value="">Any</option>
                  {FURNISHING.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="font-medium">Move in</span>
                <select name="movein" defaultValue={f.moveIn ?? ""} className="input-field">
                  <option value="">Any time</option>
                  {MOVE_IN.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="font-medium">Possession</span>
                <select name="possession" defaultValue={f.possession ?? ""} className="input-field">
                  <option value="">Any</option>
                  <option value="ready">Ready to move</option>
                  <option value="under_construction">Under construction</option>
                </select>
              </label>
              <fieldset className="space-y-1.5">
                <legend className="font-medium">Amenities</legend>
                {FILTER_AMENITIES.map((a) => (
                  <label key={a} className="flex items-center gap-2">
                    <input type="checkbox" name="amenities" value={a} defaultChecked={f.amenities.includes(a)} /> {AMENITIES.find((x) => x.value === a)?.label}
                  </label>
                ))}
              </fieldset>
              <label className="block space-y-1.5">
                <span className="font-medium">Posted by</span>
                <select name="by" defaultValue={f.postedBy ?? ""} className="input-field">
                  <option value="">Owners and agents</option>
                  <option value="owner">Owners only</option>
                  <option value="agent">Agents only</option>
                </select>
              </label>
              <fieldset className="space-y-1.5">
                <legend className="font-medium">Show only</legend>
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="verified" value="1" defaultChecked={f.verified} /> Verified listings or agents
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="photos" value="1" defaultChecked={f.photos} /> With photos
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="pets" value="1" defaultChecked={f.pets} /> Pets allowed
                </label>
              </fieldset>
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

        <section className="min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-heading text-2xl font-semibold tracking-tight">{describeSearch(f)}</h1>
              <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">
                {total ? `${total.toLocaleString("en-IN")} result${total === 1 ? "" : "s"}` : "No results yet"}
                {view === "list" && pages > 1 ? ` · page ${f.page} of ${pages}` : ""}
                {view === "map" ? ` · ${pins.length} on the map` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <SaveSearchButton query={query} label={describeSearch(f)} />
              <div className="inline-flex overflow-hidden rounded-lg border border-[color:var(--border)] text-sm">
                <Link href={`/explore${viewQuery("list")}`} aria-current={view === "list" ? "page" : undefined} className={`inline-flex items-center gap-1 px-3 py-2 ${view === "list" ? "bg-[color:var(--surface-muted)] font-semibold" : ""}`}>
                  <List className="h-4 w-4" /> List
                </Link>
                <Link href={`/explore${viewQuery("map")}`} aria-current={view === "map" ? "page" : undefined} className={`inline-flex items-center gap-1 px-3 py-2 ${view === "map" ? "bg-[color:var(--surface-muted)] font-semibold" : ""}`}>
                  <MapIcon className="h-4 w-4" /> Map
                </Link>
              </div>
            </div>
          </div>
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

          {view === "map" ? (
            <div className="mt-5 space-y-2">
              <ListingsMap pins={pins} />
              {listings.length > pins.length ? (
                <p className="text-xs text-[color:var(--muted-foreground)]">
                  {listings.length - pins.length} listing{listings.length - pins.length === 1 ? " has" : "s have"} no map location yet.{" "}
                  <Link href={`/explore${viewQuery("list")}`} className="font-medium text-[color:var(--brand)]">
                    See them in the list
                  </Link>
                </p>
              ) : null}
            </div>
          ) : listings.length ? (
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {ad ? <AdCard ad={ad} /> : null}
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
                . Save this search and we&apos;ll show you new matches when you come back.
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

          {view === "list" && pages > 1 ? (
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
