import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { ContactButtons } from "@/components/leads/contact-buttons";
import { ScoreBadge, StatusBadge } from "@/components/leads/status-badge";
import { formatDate, formatPhone, startOfIstDay } from "@/lib/format";
import { LEAD_SOURCES, LEAD_STATUSES, labelFor } from "@/lib/leads/constants";
import { describeRequirement } from "@/lib/leads/describe";
import { PAGE_SIZE, getTeam, listLeads, primaryRequirement, type LeadFilters } from "@/lib/leads/queries";
import { getSession } from "@/lib/session";

const statusTabs = [{ value: "open", label: "Open" }, { value: "ready", label: "Ready to share" }, { value: "", label: "All" }, ...LEAD_STATUSES];

export default async function LeadsPage({ searchParams }: { searchParams: Promise<LeadFilters> }) {
  const session = await getSession();
  const raw = await searchParams;
  const filters: LeadFilters = { ...raw, status: raw.status ?? "open" };

  const [{ leads, total, page }, team] = await Promise.all([
    listLeads(session.org.orgId, filters, session.userId),
    getTeam(session.org.orgId)
  ]);
  const names = new Map(team.map((m) => [m.userId, m.userId === session.userId ? "You" : m.name]));
  const sender = { name: session.fullName || "your broker", orgName: session.org.orgName };
  const todayStart = startOfIstDay().getTime();
  const isFiltered = Boolean(filters.q || filters.source || filters.assignee || (filters.status && filters.status !== "open"));

  const hrefWith = (changes: Partial<LeadFilters>) => {
    const params = new URLSearchParams();
    const next = { ...filters, page: undefined, ...changes };
    for (const [k, v] of Object.entries(next)) {
      if (k === "status" && v === "open") continue; // default
      if (v !== undefined) params.set(k, v);
    }
    const qs = params.toString();
    return `/dashboard/leads${qs ? `?${qs}` : ""}`;
  };

  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Leads</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">
            {total} {total === 1 ? "lead" : "leads"}
            {session.canSeeAllLeads ? "" : " assigned to you"}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/dashboard/leads/import" className="btn-secondary">
            <Upload className="h-4 w-4" />
            Import CSV
          </Link>
          <Link href="/dashboard/leads/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            Add lead
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {statusTabs.map((tab) => {
          const active = (filters.status ?? "") === tab.value;
          return (
            <Link
              key={tab.value || "all"}
              href={hrefWith({ status: tab.value })}
              className={`search-chip ${active ? "border-[color:var(--brand)] text-[color:var(--brand)]" : ""}`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      <form className="flex flex-wrap items-end gap-2" action="/dashboard/leads">
        <input type="hidden" name="status" value={filters.status ?? ""} />
        <input
          name="q"
          type="search"
          defaultValue={filters.q ?? ""}
          placeholder="Name, phone or email"
          className="input-field w-56 py-1.5 text-sm"
        />
        <select name="source" defaultValue={filters.source ?? ""} className="input-field w-40 py-1.5 text-sm" aria-label="Source">
          <option value="">All sources</option>
          {LEAD_SOURCES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        {session.canSeeAllLeads ? (
          <select name="assignee" defaultValue={filters.assignee ?? ""} className="input-field w-44 py-1.5 text-sm" aria-label="Assigned to">
            <option value="">Anyone</option>
            <option value="me">Me</option>
            <option value="none">Not assigned</option>
            {team
              .filter((m) => m.userId !== session.userId)
              .map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
          </select>
        ) : null}
        <button type="submit" className="btn-secondary py-1.5 text-sm">
          Filter
        </button>
        {isFiltered ? (
          <Link href="/dashboard/leads" className="py-1.5 text-sm text-[color:var(--brand)]">
            Clear
          </Link>
        ) : null}
      </form>

      {leads.length === 0 ? (
        <div className="surface-panel text-center text-sm text-[color:var(--muted-foreground)]">
          {isFiltered ? (
            "No leads match these filters."
          ) : (
            <>
              No leads yet.{" "}
              <Link href="/dashboard/leads/new" className="font-medium text-[color:var(--brand)]">
                Add one
              </Link>{" "}
              or{" "}
              <Link href="/dashboard/leads/import" className="font-medium text-[color:var(--brand)]">
                import a CSV
              </Link>
              .
            </>
          )}
        </div>
      ) : (
        <div className="surface-panel overflow-x-auto p-0">
          <table className="data-table min-w-[900px]">
            <thead>
              <tr>
                <th>Name</th>
                <th>Looking for</th>
                <th>Status</th>
                <th>Source</th>
                <th>Next follow-up</th>
                <th>Assigned to</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => {
                const overdue =
                  lead.next_follow_up_at && new Date(lead.next_follow_up_at).getTime() < todayStart && !["won", "lost"].includes(lead.status);
                return (
                  <tr key={lead.id}>
                    <td className="whitespace-nowrap">
                      <Link href={`/dashboard/leads/${lead.id}`} className="font-semibold hover:text-[color:var(--brand)]">
                        {lead.full_name}
                      </Link>
                      <p className="text-[color:var(--muted-foreground)]">{formatPhone(lead.phone) || lead.email || "—"}</p>
                    </td>
                    <td>{describeRequirement(primaryRequirement(lead)) || <span className="text-[color:var(--muted-foreground)]">—</span>}</td>
                    <td className="whitespace-nowrap">
                      <StatusBadge status={lead.status} /> <ScoreBadge score={lead.lead_score} />
                    </td>
                    <td className="text-[color:var(--muted-foreground)]">{labelFor("source", lead.source)}</td>
                    <td className={`whitespace-nowrap ${overdue ? "font-semibold text-rose-600 dark:text-rose-300" : ""}`}>
                      {formatDate(lead.next_follow_up_at)}
                    </td>
                    <td>{lead.assigned_to ? (names.get(lead.assigned_to) ?? "—") : <span className="text-[color:var(--muted-foreground)]">Not assigned</span>}</td>
                    <td>
                      <ContactButtons phone={lead.phone} name={lead.full_name} sender={sender} compact />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {lastPage > 1 ? (
        <div className="flex items-center justify-between text-sm">
          <span className="text-[color:var(--muted-foreground)]">
            Page {page} of {lastPage}
          </span>
          <div className="flex gap-2">
            {page > 1 ? (
              <Link href={hrefWith({ page: String(page - 1) })} className="btn-secondary py-1.5 text-sm">
                Previous
              </Link>
            ) : null}
            {page < lastPage ? (
              <Link href={hrefWith({ page: String(page + 1) })} className="btn-secondary py-1.5 text-sm">
                Next
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
