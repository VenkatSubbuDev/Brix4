import Link from "next/link";
import { Star } from "lucide-react";
import { formatDate, formatINR, formatPhone } from "@/lib/format";
import { getAgencyReviews, getDuplicates, getLocalityReviewsForAdmin, getReports } from "@/lib/admin";
import { hideLocalityReview, hideReview, moderateListing } from "@/lib/admin-actions";
import { REPORT_REASONS } from "@/lib/portal-format";

export const metadata = { title: "Reports and reviews · Admin · Brix4" };

const reasonLabel = (v: string) => REPORT_REASONS.find((r) => r.value === v)?.label ?? v;

function Action({ fn, fields, label, danger }: { fn: (fd: FormData) => Promise<void>; fields: Record<string, string>; label: string; danger?: boolean }) {
  return (
    <form action={fn}>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button type="submit" className={`rounded-md border px-2 py-1 text-xs font-medium ${danger ? "border-rose-300 text-rose-700 dark:text-rose-300" : "border-[color:var(--border)]"}`}>
        {label}
      </button>
    </form>
  );
}

export default async function AdminModerationPage() {
  const [reports, duplicates, reviews, areaReviews] = await Promise.all([getReports(), getDuplicates(), getAgencyReviews(), getLocalityReviewsForAdmin()]);
  const groups = Map.groupBy(duplicates, (d) => d.group_key);

  return (
    <div className="space-y-6">
      <section className="surface-panel overflow-x-auto p-0">
        <h2 className="border-b border-[color:var(--border)] px-4 py-2.5 text-sm font-semibold">Open reports ({reports.length})</h2>
        {reports.length === 0 ? (
          <p className="px-4 py-3 text-sm text-[color:var(--muted-foreground)]">No open reports.</p>
        ) : (
          <table className="w-full min-w-[760px] text-left text-sm">
            <tbody className="divide-y divide-[color:var(--border)]">
              {reports.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="px-4 py-2.5">
                    <a href={`/property/${r.property_id}`} target="_blank" rel="noreferrer" className="font-medium hover:text-[color:var(--brand)]">
                      {r.title}
                    </a>
                    <p className="text-xs text-[color:var(--muted-foreground)]">{r.agency}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="font-medium">{reasonLabel(r.reason)}</p>
                    {r.details ? <p className="max-w-sm text-xs text-[color:var(--muted-foreground)]">{r.details}</p> : null}
                  </td>
                  <td className="px-4 py-2.5 text-xs">
                    {r.reporter_phone ? formatPhone(r.reporter_phone) : "—"}
                    <p className="text-[color:var(--muted-foreground)]">{formatDate(r.created_at)}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex gap-1">
                      <Action fn={moderateListing} fields={{ id: r.property_id, action: "approve" }} label="Dismiss" />
                      <Action fn={moderateListing} fields={{ id: r.property_id, action: "hide" }} label="Hide listing" danger />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="surface-panel overflow-x-auto p-0">
        <h2 className="border-b border-[color:var(--border)] px-4 py-2.5 text-sm font-semibold">
          Possible duplicates ({groups.size} group{groups.size === 1 ? "" : "s"})
        </h2>
        <p className="px-4 pt-2 text-xs text-[color:var(--muted-foreground)]">Public listings with the same city, sale or rent, bedrooms, area and project or locality, priced within 5% of each other.</p>
        {groups.size === 0 ? (
          <p className="px-4 py-3 text-sm text-[color:var(--muted-foreground)]">None found.</p>
        ) : (
          <ul className="divide-y divide-[color:var(--border)]">
            {[...groups.values()].map((g) => (
              <li key={g[0].group_key} className="space-y-1 px-4 py-3">
                {g.map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>
                      <a href={`/property/${d.id}`} target="_blank" rel="noreferrer" className="font-medium hover:text-[color:var(--brand)]">
                        {d.title}
                      </a>{" "}
                      <span className="text-xs text-[color:var(--muted-foreground)]">
                        {d.agency} · {formatINR(d.price)} · {formatDate(d.created_at)}
                      </span>
                    </span>
                    <Action fn={moderateListing} fields={{ id: d.id, action: "hide" }} label="Hide" danger />
                  </div>
                ))}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="surface-panel overflow-x-auto p-0">
        <h2 className="border-b border-[color:var(--border)] px-4 py-2.5 text-sm font-semibold">Agency reviews ({reviews.length})</h2>
        {reviews.length === 0 ? (
          <p className="px-4 py-3 text-sm text-[color:var(--muted-foreground)]">No reviews yet.</p>
        ) : (
          <table className="w-full min-w-[760px] text-left text-sm">
            <tbody className="divide-y divide-[color:var(--border)]">
              {reviews.map((r) => (
                <tr key={r.id} className={`align-top ${r.hidden ? "opacity-60" : ""}`}>
                  <td className="px-4 py-2.5 font-medium">{r.agency}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-0.5">
                      {r.rating} <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="max-w-md">{r.comment || <span className="text-[color:var(--muted-foreground)]">No comment</span>}</p>
                    <p className="text-xs text-[color:var(--muted-foreground)]">
                      {r.reviewer_name} · {formatPhone(r.reviewer_phone)} · {formatDate(r.created_at)}
                    </p>
                  </td>
                  <td className="px-4 py-2.5">
                    <Action fn={hideReview} fields={{ id: r.id, hidden: r.hidden ? "no" : "yes" }} label={r.hidden ? "Show again" : "Hide"} danger={!r.hidden} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="surface-panel overflow-x-auto p-0">
        <h2 className="border-b border-[color:var(--border)] px-4 py-2.5 text-sm font-semibold">Area reviews ({areaReviews.length})</h2>
        {areaReviews.length === 0 ? (
          <p className="px-4 py-3 text-sm text-[color:var(--muted-foreground)]">No area reviews yet.</p>
        ) : (
          <table className="w-full min-w-[760px] text-left text-sm">
            <tbody className="divide-y divide-[color:var(--border)]">
              {areaReviews.map((r) => (
                <tr key={r.id} className={`align-top ${r.hidden ? "opacity-60" : ""}`}>
                  <td className="px-4 py-2.5 font-medium">
                    {r.locality}, {r.city}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-0.5">
                      {r.rating} <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="max-w-md">{r.comment || <span className="text-[color:var(--muted-foreground)]">No comment</span>}</p>
                    <p className="text-xs text-[color:var(--muted-foreground)]">
                      {r.reviewer_name} · {formatDate(r.created_at)}
                    </p>
                  </td>
                  <td className="px-4 py-2.5">
                    <Action fn={hideLocalityReview} fields={{ id: r.id, hidden: r.hidden ? "no" : "yes" }} label={r.hidden ? "Show again" : "Hide"} danger={!r.hidden} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className="text-xs text-[color:var(--muted-foreground)]">
        Listings waiting for a first look are in{" "}
        <Link href="/dashboard/admin/listings?queue=unreviewed" className="text-[color:var(--brand)]">
          Listings → To review
        </Link>
        .
      </p>
    </div>
  );
}
