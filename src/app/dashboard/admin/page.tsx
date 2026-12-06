import Link from "next/link";
import { formatDate } from "@/lib/format";
import { getOverview, PLANS, statusTone } from "@/lib/admin";
import { labelFor } from "@/lib/leads/constants";
import { LISTING_PROPERTY_TYPES } from "@/lib/properties/constants";

export const metadata = { title: "Admin · Brix4" };

function Breakdown({ title, rows, href }: { title: string; rows: { label: string; n: number; link?: string }[]; href?: string }) {
  const total = rows.reduce((sum, r) => sum + r.n, 0) || 1;
  return (
    <section className="surface-panel p-0">
      <h2 className="flex items-center justify-between border-b border-[color:var(--border)] px-4 py-2.5 text-sm font-semibold">
        {title}
        {href ? (
          <Link href={href} className="text-xs font-medium text-[color:var(--brand)]">
            See all
          </Link>
        ) : null}
      </h2>
      {rows.length === 0 ? (
        <p className="px-4 py-3 text-sm text-[color:var(--muted-foreground)]">Nothing yet.</p>
      ) : (
        <ul className="space-y-2.5 px-4 py-3">
          {rows.map((r) => (
            <li key={r.label} className="text-sm">
              <div className="flex justify-between gap-2">
                {r.link ? (
                  <Link href={r.link} className="hover:text-[color:var(--brand)]">
                    {r.label}
                  </Link>
                ) : (
                  <span>{r.label}</span>
                )}
                <span className="font-semibold tabular-nums">{r.n}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-[color:var(--surface-muted)]">
                <div className="h-1.5 rounded-full bg-[color:var(--brand)]" style={{ width: `${Math.max(2, (r.n / total) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const sorted = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]);

export default async function AdminOverviewPage() {
  const o = await getOverview();
  const typeLabel = (v: string) => LISTING_PROPERTY_TYPES.find((t) => t.value === v)?.label ?? v;
  const maxWeek = Math.max(1, ...o.signups_by_week.map((w) => w.n));

  const cards = [
    { label: "Agencies", value: o.agencies, hint: `${o.new_agencies_30d} new in 30 days`, href: "/dashboard/admin/agencies" },
    { label: "Users", value: o.users, hint: `${o.active_7d} active this week · ${o.active_30d} in 30 days`, href: "/dashboard/admin/users" },
    { label: "Leads", value: o.leads, hint: `${o.leads_30d} added in 30 days` },
    { label: "Listings", value: o.listings, hint: `${o.listings_available} available · ${o.agent_sites} agent sites`, href: "/dashboard/admin/listings" }
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => {
          const body = (
            <>
              <p className="text-sm text-[color:var(--muted-foreground)]">{c.label}</p>
              <p className="mt-1 font-heading text-3xl font-semibold tabular-nums">{c.value}</p>
              <p className="text-xs text-[color:var(--muted-foreground)]">{c.hint}</p>
            </>
          );
          return c.href ? (
            <Link key={c.label} href={c.href} className="surface-panel block p-4 transition hover:border-[color:var(--border-strong)]">
              {body}
            </Link>
          ) : (
            <div key={c.label} className="surface-panel p-4">
              {body}
            </div>
          );
        })}
      </div>

      <section className="surface-panel">
        <h2 className="text-sm font-semibold">New agencies per week (last 12 weeks)</h2>
        {o.signups_by_week.length === 0 ? (
          <p className="mt-2 text-sm text-[color:var(--muted-foreground)]">No signups in the last 12 weeks.</p>
        ) : (
          <div className="mt-4 flex h-32 items-end gap-2">
            {o.signups_by_week.map((w) => (
              <div key={w.week} className="flex flex-1 flex-col items-center gap-1" title={`Week of ${formatDate(w.week)}: ${w.n}`}>
                <span className="text-xs font-semibold tabular-nums">{w.n}</span>
                <div className="w-full max-w-10 rounded-t bg-[color:var(--brand)]" style={{ height: `${(w.n / maxWeek) * 90}px` }} />
                <span className="text-[10px] text-[color:var(--muted-foreground)]">
                  {new Date(w.week).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Breakdown
          title="Subscriptions"
          href="/dashboard/admin/agencies"
          rows={sorted(o.by_status).map(([k, n]) => ({ label: statusTone(k).label, n, link: `/dashboard/admin/agencies?status=${k}` }))}
        />
        <Breakdown
          title="Plans"
          rows={sorted(o.by_plan).map(([k, n]) => ({ label: PLANS.find((p) => p.value === k)?.label ?? k, n, link: `/dashboard/admin/agencies?plan=${k}` }))}
        />
        <Breakdown title="Users by city" href="/dashboard/admin/users" rows={o.users_by_city.map((c) => ({ label: c.city, n: c.n }))} />
        <Breakdown
          title="Listings by category"
          href="/dashboard/admin/listings"
          rows={sorted(o.listings_by_type).map(([k, n]) => ({ label: typeLabel(k), n, link: `/dashboard/admin/listings?type=${k}` }))}
        />
        <Breakdown title="Leads by source" rows={sorted(o.leads_by_source).map(([k, n]) => ({ label: k === "unknown" ? "Not known" : labelFor("source", k), n }))} />
        <Breakdown title="Leads by stage" rows={sorted(o.leads_by_status).map(([k, n]) => ({ label: labelFor("status", k), n }))} />
      </div>
    </div>
  );
}
