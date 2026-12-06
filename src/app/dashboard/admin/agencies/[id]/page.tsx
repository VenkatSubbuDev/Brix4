import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, ChevronLeft } from "lucide-react";
import { verifyAgency } from "@/lib/admin-actions";
import { SubscriptionForm } from "@/components/admin/subscription-form";
import { formatDate, formatINR, formatPhone } from "@/lib/format";
import { getAgencies, getAgencyMembers, getListings, statusTone, requestTime, timeAgo } from "@/lib/admin";
import { ROLE_LABELS } from "@/lib/leads/constants";
import { LISTING_PROPERTY_TYPES, PROPERTY_STATUSES } from "@/lib/properties/constants";

export const metadata = { title: "Agency · Admin · Brix4" };

export default async function AdminAgencyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [agencies, members, listings] = await Promise.all([getAgencies(), getAgencyMembers(id), getListings({ org: id }, 50)]);
  const agency = agencies.find((a) => a.id === id);
  if (!agency) notFound();
  const tone = statusTone(agency.subscription_status);
  const now = requestTime();
  const label = <T extends { value: string; label: string }>(list: readonly T[], v: string) => list.find((x) => x.value === v)?.label ?? v;

  return (
    <div className="space-y-5">
      <Link href="/dashboard/admin/agencies" className="inline-flex items-center gap-1 text-sm text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)]">
        <ChevronLeft className="h-4 w-4" /> Agencies
      </Link>

      <section className="surface-panel">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-xl font-semibold">{agency.name}</h2>
            <p className="text-sm text-[color:var(--muted-foreground)]">
              {[agency.city, agency.phone ? formatPhone(agency.phone) : null, `joined ${formatDate(agency.created_at)}`].filter(Boolean).join(" · ")}
            </p>
            {agency.slug ? (
              <a href={`https://${agency.slug}.brix4.com`} target="_blank" rel="noreferrer" className="text-sm text-[color:var(--brand)]">
                {agency.slug}.brix4.com
              </a>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <form action={verifyAgency}>
              <input type="hidden" name="org_id" value={agency.id} />
              <input type="hidden" name="verified" value={agency.verified ? "no" : "yes"} />
              <button
                type="submit"
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium ${
                  agency.verified ? "border-emerald-300 text-emerald-700 dark:text-emerald-300" : "border-[color:var(--border)]"
                }`}
              >
                <BadgeCheck className="h-3.5 w-3.5" /> {agency.verified ? "Verified agency (remove)" : "Mark agency verified"}
              </button>
            </form>
            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${tone.tone}`}>{tone.label}</span>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {[
            ["Team", agency.members],
            ["Leads", `${agency.leads} (${agency.leads_30d} in 30 d)`],
            ["Listings", agency.listings],
            ["Last active", timeAgo(agency.last_active, now)]
          ].map(([k, v]) => (
            <div key={k as string}>
              <dt className="text-xs text-[color:var(--muted-foreground)]">{k}</dt>
              <dd className="font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="surface-panel">
        <h2 className="mb-3 text-sm font-semibold">Subscription</h2>
        <SubscriptionForm
          orgId={agency.id}
          plan={agency.plan}
          status={agency.subscription_status}
          planEndsAt={agency.plan_ends_at}
          notes={agency.admin_notes}
        />
      </section>

      <section className="surface-panel overflow-x-auto p-0">
        <h2 className="border-b border-[color:var(--border)] px-4 py-2.5 text-sm font-semibold">Team ({members.length})</h2>
        <table className="w-full min-w-[640px] text-left text-sm">
          <tbody className="divide-y divide-[color:var(--border)]">
            {members.map((m) => (
              <tr key={m.user_id}>
                <td className="px-4 py-2.5">
                  <p className="font-medium">{m.full_name || "—"}</p>
                  <p className="text-xs text-[color:var(--muted-foreground)]">{m.email}</p>
                </td>
                <td className="px-4 py-2.5">{ROLE_LABELS[m.role] ?? m.role}</td>
                <td className="px-4 py-2.5">{m.last_city || "—"}</td>
                <td className="px-4 py-2.5 capitalize">{m.last_platform || "—"}</td>
                <td className="px-4 py-2.5 whitespace-nowrap">{timeAgo(m.last_seen_at, now)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="surface-panel overflow-x-auto p-0">
        <h2 className="flex justify-between border-b border-[color:var(--border)] px-4 py-2.5 text-sm font-semibold">
          Listings
          <Link href={`/dashboard/admin/listings?org=${agency.id}`} className="text-xs font-medium text-[color:var(--brand)]">
            See all
          </Link>
        </h2>
        {listings.length === 0 ? (
          <p className="px-4 py-3 text-sm text-[color:var(--muted-foreground)]">No listings yet.</p>
        ) : (
          <table className="w-full min-w-[640px] text-left text-sm">
            <tbody className="divide-y divide-[color:var(--border)]">
              {listings.slice(0, 10).map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 font-medium">{l.title}</td>
                  <td className="px-4 py-2.5">{label(LISTING_PROPERTY_TYPES, l.property_type)}</td>
                  <td className="px-4 py-2.5">{[l.locality, l.city].filter(Boolean).join(", ")}</td>
                  <td className="px-4 py-2.5 text-right">{formatINR(l.price)}</td>
                  <td className="px-4 py-2.5">{label(PROPERTY_STATUSES, l.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
