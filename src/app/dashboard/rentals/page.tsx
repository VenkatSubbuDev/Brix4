import Link from "next/link";
import { Plus } from "lucide-react";
import { formatDate, formatINR, phoneDigits } from "@/lib/format";
import { daysUntil, listRentals } from "@/lib/rentals/queries";
import { getSession } from "@/lib/session";

export default async function RentalsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const session = await getSession();
  const view = tab === "past" ? "past" : "active";
  const rentals = await listRentals(session.org.orgId, view);
  const endingSoon = view === "active" ? rentals.filter((r) => daysUntil(r.end_date) <= 30).length : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Rentals</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">
            Flats you have let. Brix4 reminds you 30 and 7 days before an agreement ends.
            {endingSoon ? <b className="text-amber-700 dark:text-amber-300"> {endingSoon} ending within 30 days.</b> : null}
          </p>
        </div>
        <Link href="/dashboard/rentals/new" className="btn-primary">
          <Plus className="h-4 w-4" /> Add a rental
        </Link>
      </div>

      <nav className="flex gap-1 border-b border-[color:var(--border)] text-sm">
        {[
          ["active", "Active"],
          ["past", "Renewed and ended"]
        ].map(([v, label]) => (
          <Link
            key={v}
            href={v === "active" ? "/dashboard/rentals" : "/dashboard/rentals?tab=past"}
            className={`-mb-px border-b-2 px-3 py-2 font-medium ${view === v ? "border-[color:var(--brand)] text-[color:var(--brand)]" : "border-transparent text-[color:var(--muted-foreground)]"}`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {rentals.length === 0 ? (
        <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">
          {view === "active" ? "No active rentals. Add one when a tenant signs, and you'll get renewal reminders." : "Nothing here yet."}
        </p>
      ) : (
        <div className="surface-panel overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-[color:var(--muted-foreground)]">
              <tr className="border-b border-[color:var(--border)]">
                <th className="px-3 py-2 font-medium">Tenant / property</th>
                <th className="px-3 py-2 text-right font-medium">Rent</th>
                <th className="px-3 py-2 font-medium">Ends</th>
                <th className="px-3 py-2 font-medium">Commission</th>
                <th className="px-3 py-2 font-medium">Call</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--border)]">
              {rentals.map((r) => {
                const days = daysUntil(r.end_date);
                const soon = view === "active" && days <= 30;
                const tenant = phoneDigits(r.tenant_phone);
                const landlord = phoneDigits(r.landlord_phone);
                return (
                  <tr key={r.id} className="hover:bg-[color:var(--surface-muted)]">
                    <td className="px-3 py-2">
                      <Link href={`/dashboard/rentals/${r.id}`} className="font-medium hover:text-[color:var(--brand)]">
                        {r.tenant_name}
                      </Link>
                      <p className="text-xs text-[color:var(--muted-foreground)]">{r.properties?.title ?? "Property not in Brix4"}</p>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatINR(r.monthly_rent)}</td>
                    <td className="px-3 py-2">
                      {formatDate(r.end_date)}
                      {soon ? (
                        <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                          {days < 0 ? "Ended" : days === 0 ? "Today" : `${days} days`}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">{r.commission_amount == null ? "—" : `${formatINR(r.commission_amount)}${r.commission_received ? " · paid" : " · due"}`}</td>
                    <td className="space-x-3 px-3 py-2 whitespace-nowrap">
                      {tenant ? (
                        <a href={`tel:+${tenant}`} className="text-[color:var(--brand)] hover:underline">
                          Tenant
                        </a>
                      ) : null}
                      {landlord ? (
                        <a href={`tel:+${landlord}`} className="text-[color:var(--brand)] hover:underline">
                          Landlord
                        </a>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
