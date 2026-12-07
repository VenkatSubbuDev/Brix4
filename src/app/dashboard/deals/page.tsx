import Link from "next/link";
import { Plus } from "lucide-react";
import { commission, DEAL_STATUSES, dealStatusLabel } from "@/lib/deals/constants";
import { listDeals, summarize } from "@/lib/deals/queries";
import { formatDate, formatINR } from "@/lib/format";
import { getSession } from "@/lib/session";

const PAYMENT = {
  pending: { label: "Not paid", tone: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100" },
  partial: { label: "Part paid", tone: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200" },
  received: { label: "Paid", tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" }
} as const;

export default async function DealsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const session = await getSession();
  const tab = DEAL_STATUSES.some((s) => s.value === status) ? status : undefined;
  const all = await listDeals(session.org.orgId);
  const deals = tab ? all.filter((d) => d.status === tab) : all;
  const yearStart = new Date(new Date().getFullYear(), new Date().getMonth() >= 3 ? 3 : -9, 1); // Indian financial year, from 1 April
  const fy = summarize(all.filter((d) => new Date(d.token_date ?? d.created_at) >= yearStart));
  const total = summarize(all);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Deals</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">Tokens, agreements and the commission still to collect.</p>
        </div>
        <Link href="/dashboard/deals/new" className="btn-primary">
          <Plus className="h-4 w-4" /> Record a deal
        </Link>
      </div>

      <dl className="grid gap-3 sm:grid-cols-4">
        {[
          ["Deals this financial year", String(fy.count)],
          ["Value this year", formatINR(fy.value)],
          ["Your commission this year", formatINR(fy.earned)],
          ["Commission still due (all deals)", formatINR(total.due)]
        ].map(([k, v]) => (
          <div key={k} className="surface-panel">
            <dt className="text-xs text-[color:var(--muted-foreground)]">{k}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      <nav className="flex gap-1 overflow-x-auto border-b border-[color:var(--border)] text-sm" aria-label="Deal stage">
        {[{ value: undefined, label: "All" }, ...DEAL_STATUSES].map((s) => (
          <Link
            key={s.label}
            href={s.value ? `/dashboard/deals?status=${s.value}` : "/dashboard/deals"}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 font-medium ${tab === s.value ? "border-[color:var(--brand)] text-[color:var(--brand)]" : "border-transparent text-[color:var(--muted-foreground)]"}`}
          >
            {s.label}
          </Link>
        ))}
      </nav>

      {deals.length === 0 ? (
        <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">
          No deals yet. When a buyer pays the token, record it here or from the lead&apos;s page.
        </p>
      ) : (
        <div className="surface-panel overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-[color:var(--muted-foreground)]">
              <tr className="border-b border-[color:var(--border)]">
                <th className="px-3 py-2 font-medium">Buyer / property</th>
                <th className="px-3 py-2 font-medium">Stage</th>
                <th className="px-3 py-2 text-right font-medium">Value</th>
                <th className="px-3 py-2 text-right font-medium">Your commission</th>
                <th className="px-3 py-2 font-medium">Payment</th>
                <th className="px-3 py-2 font-medium">Token date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--border)]">
              {deals.map((d) => {
                const c = commission(d);
                const pay = PAYMENT[d.payment_status];
                return (
                  <tr key={d.id} className="hover:bg-[color:var(--surface-muted)]">
                    <td className="px-3 py-2">
                      <Link href={`/dashboard/deals/${d.id}`} className="font-medium hover:text-[color:var(--brand)]">
                        {d.leads?.full_name ?? "Buyer not in Brix4"}
                      </Link>
                      <p className="text-xs text-[color:var(--muted-foreground)]">{d.properties?.title ?? "—"}</p>
                    </td>
                    <td className="px-3 py-2">{dealStatusLabel(d.status)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{d.deal_value == null ? "—" : formatINR(d.deal_value)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{c.ours == null ? "—" : formatINR(c.ours)}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${pay.tone}`}>{pay.label}</span>
                    </td>
                    <td className="px-3 py-2 text-[color:var(--muted-foreground)]">{formatDate(d.token_date)}</td>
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
