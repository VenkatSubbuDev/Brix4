import Link from "next/link";
import { formatDate } from "@/lib/format";
import { getAgencies, PLANS, statusTone, SUBSCRIPTION_STATUSES, requestTime, timeAgo } from "@/lib/admin";

export const metadata = { title: "Agencies · Admin · Brix4" };

export default async function AdminAgenciesPage({
  searchParams
}: {
  searchParams: Promise<{ q?: string; status?: string; plan?: string }>;
}) {
  const { q = "", status = "", plan = "" } = await searchParams;
  const all = await getAgencies();
  const needle = q.trim().toLowerCase();
  const agencies = all.filter(
    (a) =>
      (!status || a.subscription_status === status) &&
      (!plan || a.plan === plan) &&
      (!needle ||
        [a.name, a.slug, a.city, a.owner_name, a.owner_email, a.phone].some((v) => v?.toLowerCase().includes(needle)))
  );
  const now = requestTime();

  return (
    <div className="space-y-4">
      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search agency, owner, email, city" className="input-field max-w-xs py-1.5 text-sm" />
        <select name="status" defaultValue={status} className="input-field w-auto py-1.5 text-sm">
          <option value="">All statuses</option>
          {SUBSCRIPTION_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <select name="plan" defaultValue={plan} className="input-field w-auto py-1.5 text-sm">
          <option value="">All plans</option>
          {PLANS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        <button type="submit" className="btn-secondary py-1.5 text-sm">
          Filter
        </button>
      </form>

      <p className="text-sm text-[color:var(--muted-foreground)]">
        {agencies.length} of {all.length} agencies
      </p>

      <div className="surface-panel overflow-x-auto p-0">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="border-b border-[color:var(--border)] text-xs text-[color:var(--muted-foreground)]">
            <tr>
              <th className="px-4 py-2.5 font-medium">Agency</th>
              <th className="px-4 py-2.5 font-medium">Owner</th>
              <th className="px-4 py-2.5 font-medium">Plan</th>
              <th className="px-4 py-2.5 font-medium">Paid until</th>
              <th className="px-4 py-2.5 text-right font-medium">Team</th>
              <th className="px-4 py-2.5 text-right font-medium">Leads (30 d)</th>
              <th className="px-4 py-2.5 text-right font-medium">Listings</th>
              <th className="px-4 py-2.5 font-medium">Last active</th>
              <th className="px-4 py-2.5 font-medium">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[color:var(--border)]">
            {agencies.map((a) => {
              const tone = statusTone(a.subscription_status);
              const expired = a.plan_ends_at && new Date(a.plan_ends_at).getTime() < now;
              return (
                <tr key={a.id} className="align-top">
                  <td className="px-4 py-3">
                    <Link href={`/dashboard/admin/agencies/${a.id}`} className="font-semibold hover:text-[color:var(--brand)]">
                      {a.name}
                    </Link>
                    <p className="text-xs text-[color:var(--muted-foreground)]">
                      {[a.city, a.slug ? `${a.slug}.brix4.com` : null].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p>{a.owner_name || "—"}</p>
                    <p className="text-xs text-[color:var(--muted-foreground)]">{a.owner_email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone.tone}`}>{tone.label}</span>
                    <p className="mt-1 text-xs capitalize text-[color:var(--muted-foreground)]">{a.plan}</p>
                  </td>
                  <td className={`px-4 py-3 ${expired ? "font-medium text-rose-600 dark:text-rose-300" : ""}`}>
                    {a.plan_ends_at ? formatDate(a.plan_ends_at) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{a.members}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {a.leads} <span className="text-xs text-[color:var(--muted-foreground)]">({a.leads_30d})</span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{a.listings}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{timeAgo(a.last_active, now)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatDate(a.created_at)}</td>
                </tr>
              );
            })}
            {agencies.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-center text-[color:var(--muted-foreground)]">
                  No agencies match.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
