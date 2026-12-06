import { Search } from "lucide-react";
import { citySuggestions } from "@/lib/india-locations";
import { BHK_OPTIONS, BUDGETS, type PortalFilters } from "@/lib/portal-format";

/**
 * The portal search box. A plain GET form to /explore, so it works before any JavaScript loads
 * and every search is a shareable link.
 */
export function SearchBar({ filters, cities = [], compact = false }: { filters?: Partial<PortalFilters>; cities?: string[]; compact?: boolean }) {
  const kind = filters?.kind ?? "sale";
  const suggestions = [...new Set([...cities, ...citySuggestions()])];

  return (
    <form action="/explore" method="get" role="search" className={compact ? "space-y-3" : "surface-panel space-y-3 p-4 sm:p-5"}>
      <fieldset className="flex gap-1 rounded-lg bg-[color:var(--surface-muted)] p-1 text-sm font-medium sm:w-fit">
        <legend className="sr-only">Buy or rent</legend>
        {(["sale", "rent"] as const).map((k) => (
          <label
            key={k}
            className="flex-1 cursor-pointer rounded-md px-4 py-1.5 text-center has-[:checked]:bg-[color:var(--card)] has-[:checked]:text-[color:var(--brand)] has-[:checked]:shadow-sm sm:flex-none"
          >
            <input type="radio" name="kind" value={k} defaultChecked={kind === k} className="sr-only" />
            {k === "sale" ? "Buy" : "Rent"}
          </label>
        ))}
      </fieldset>

      <div className="grid gap-2 sm:grid-cols-[1fr_1.4fr] lg:grid-cols-[1fr_1.4fr_0.7fr_0.8fr_auto]">
        <label className="block">
          <span className="sr-only">City</span>
          <input
            name="city"
            list="portal-cities"
            defaultValue={filters?.city ?? ""}
            placeholder="City"
            autoComplete="address-level2"
            className="input-field"
          />
          <datalist id="portal-cities">
            {suggestions.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className="block">
          <span className="sr-only">Locality, project or landmark</span>
          <input name="q" defaultValue={filters?.q ?? ""} placeholder="Locality, project or landmark" className="input-field" />
        </label>
        <label className="block">
          <span className="sr-only">Bedrooms</span>
          <select name="bhk" defaultValue={filters?.bhk ? String(filters.bhk) : ""} className="input-field">
            <option value="">Any BHK</option>
            {BHK_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="sr-only">Budget</span>
          <select name="max" defaultValue={filters?.max ? String(filters.max) : ""} className="input-field">
            <option value="">Any budget</option>
            <optgroup label="Buy">
              {BUDGETS.sale.map((o) => (
                <option key={o.value} value={o.value}>
                  Up to {o.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Rent (per month)">
              {BUDGETS.rent.map((o) => (
                <option key={o.value} value={o.value}>
                  Up to {o.label}/month
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <button type="submit" className="btn-primary justify-center sm:col-span-2 lg:col-span-1">
          <Search className="h-4 w-4" /> Search
        </button>
      </div>
    </form>
  );
}
