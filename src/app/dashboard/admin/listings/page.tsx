import Link from "next/link";
import { formatDate, formatINR } from "@/lib/format";
import { BadgeCheck, Flag } from "lucide-react";
import { getListings, LISTING_QUEUES } from "@/lib/admin";
import { moderateListing } from "@/lib/admin-actions";
import { LISTING_PROPERTY_TYPES, PROPERTY_STATUSES } from "@/lib/properties/constants";

export const metadata = { title: "Listings · Admin · Brix4" };

type Search = { type?: string; kind?: string; status?: string; city?: string; org?: string; queue?: string };

function ModerateButton({ id, action, label, danger }: { id: string; action: string; label: string; danger?: boolean }) {
  return (
    <form action={moderateListing}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="action" value={action} />
      <button type="submit" className={`rounded-md border px-2 py-1 text-xs font-medium ${danger ? "border-rose-300 text-rose-700 dark:text-rose-300" : "border-[color:var(--border)]"}`}>
        {label}
      </button>
    </form>
  );
}

export default async function AdminListingsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const f = await searchParams;
  const listings = await getListings(f, 500);
  const label = <T extends { value: string; label: string }>(list: readonly T[], v: string) => list.find((x) => x.value === v)?.label ?? v;

  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap gap-1" aria-label="Review queue">
        {LISTING_QUEUES.map((q) => {
          const params = new URLSearchParams(Object.entries({ ...f, queue: q.value }).filter(([, v]) => v) as [string, string][]);
          const active = (f.queue ?? "") === q.value;
          return (
            <Link
              key={q.value}
              href={`/dashboard/admin/listings${params.size ? `?${params}` : ""}`}
              className={`rounded-full px-3 py-1 text-sm ${active ? "bg-[color:var(--brand)] text-white" : "border border-[color:var(--border)]"}`}
            >
              {q.label}
            </Link>
          );
        })}
      </nav>
      <form className="flex flex-wrap gap-2">
        {f.queue ? <input type="hidden" name="queue" value={f.queue} /> : null}
        {f.org ? <input type="hidden" name="org" value={f.org} /> : null}
        <input name="city" defaultValue={f.city ?? ""} placeholder="City or locality" className="input-field max-w-[200px] py-1.5 text-sm" />
        <select name="type" defaultValue={f.type ?? ""} className="input-field w-auto py-1.5 text-sm">
          <option value="">All categories</option>
          {LISTING_PROPERTY_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <select name="kind" defaultValue={f.kind ?? ""} className="input-field w-auto py-1.5 text-sm">
          <option value="">Sale and rent</option>
          <option value="sale">Sale</option>
          <option value="rent">Rent</option>
        </select>
        <select name="status" defaultValue={f.status ?? ""} className="input-field w-auto py-1.5 text-sm">
          <option value="">Any status</option>
          {PROPERTY_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <button type="submit" className="btn-secondary py-1.5 text-sm">
          Filter
        </button>
        {Object.values(f).some(Boolean) ? (
          <Link href="/dashboard/admin/listings" className="btn-secondary py-1.5 text-sm">
            Clear
          </Link>
        ) : null}
      </form>

      <p className="text-sm text-[color:var(--muted-foreground)]">
        {listings.length} listing{listings.length === 1 ? "" : "s"}
        {listings.length === 500 ? " (showing the newest 500)" : ""}
      </p>

      <div className="surface-panel overflow-x-auto p-0">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="border-b border-[color:var(--border)] text-xs text-[color:var(--muted-foreground)]">
            <tr>
              <th className="px-4 py-2.5 font-medium">Listing</th>
              <th className="px-4 py-2.5 font-medium">Agency</th>
              <th className="px-4 py-2.5 font-medium">Category</th>
              <th className="px-4 py-2.5 text-right font-medium">Price</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium">Details</th>
              <th className="px-4 py-2.5 font-medium">Added</th>
              <th className="px-4 py-2.5 font-medium">Review</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[color:var(--border)]">
            {listings.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-2.5">
                  <p className="flex items-center gap-1 font-medium">
                    <a href={`/property/${l.id}`} target="_blank" rel="noreferrer" className="hover:text-[color:var(--brand)]">
                      {l.title}
                    </a>
                    {l.verified ? <BadgeCheck className="h-4 w-4 text-emerald-600" aria-label="Verified" /> : null}
                  </p>
                  {l.open_reports > 0 ? (
                    <p className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 dark:text-rose-300">
                      <Flag className="h-3 w-3" /> {l.open_reports} open report{l.open_reports === 1 ? "" : "s"}
                    </p>
                  ) : null}
                  <p className="text-xs text-[color:var(--muted-foreground)]">{[l.locality, l.city].filter(Boolean).join(", ")}</p>
                </td>
                <td className="px-4 py-2.5">
                  <Link href={`/dashboard/admin/agencies/${l.org_id}`} className="hover:text-[color:var(--brand)]">
                    {l.agency}
                  </Link>
                </td>
                <td className="px-4 py-2.5">
                  {label(LISTING_PROPERTY_TYPES, l.property_type)}
                  <p className="text-xs text-[color:var(--muted-foreground)]">{l.listing_kind === "rent" ? "Rent" : "Sale"}</p>
                </td>
                <td className="px-4 py-2.5 text-right">
                  {formatINR(l.price)}
                  {l.listing_kind === "rent" ? <span className="text-xs text-[color:var(--muted-foreground)]">/mo</span> : null}
                </td>
                <td className="px-4 py-2.5">{label(PROPERTY_STATUSES, l.status)}</td>
                <td className="px-4 py-2.5 text-xs text-[color:var(--muted-foreground)]">
                  {[
                    l.bedrooms ? `${l.bedrooms} BHK` : null,
                    l.area_sqft ? `${l.area_sqft} sq ft` : null,
                    `${l.photos} photo${l.photos === 1 ? "" : "s"}`,
                    l.has_location ? "on map" : null,
                    l.is_public ? "on site" : null
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </td>
                <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(l.created_at)}</td>
                <td className="px-4 py-2.5">
                  <div className="flex flex-wrap gap-1">
                    {!l.reviewed || l.open_reports > 0 ? <ModerateButton id={l.id} action="approve" label="Looks fine" /> : null}
                    {l.verified ? <ModerateButton id={l.id} action="unverify" label="Remove badge" /> : <ModerateButton id={l.id} action="verify" label="Verify" />}
                    {l.is_public ? <ModerateButton id={l.id} action="hide" label="Hide" danger /> : null}
                  </div>
                </td>
              </tr>
            ))}
            {listings.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-[color:var(--muted-foreground)]">
                  No listings match.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
