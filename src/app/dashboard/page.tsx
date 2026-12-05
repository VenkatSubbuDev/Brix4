import Link from "next/link";
import { Building2, CalendarClock, Plus, Trophy, Users } from "lucide-react";
import { ContactButtons } from "@/components/leads/contact-buttons";
import { LogInteractionForm } from "@/components/leads/log-interaction-form";
import { formatDate, formatTime } from "@/lib/format";
import { labelFor } from "@/lib/leads/constants";
import { describeRequirement } from "@/lib/leads/describe";
import { getFollowUps, getTodayVisits, primaryRequirement, type LeadListItem } from "@/lib/leads/queries";
import { getDashboardStats } from "@/lib/dashboard";
import { getSession } from "@/lib/session";

function formatToday() {
  return new Date().toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ mine?: string }> }) {
  const session = await getSession();
  const { mine } = await searchParams;
  const onlyMine = session.canSeeAllLeads && mine === "1";

  const [followUps, visits, stats] = await Promise.all([
    getFollowUps(session.org.orgId, onlyMine ? session.userId : undefined),
    getTodayVisits(session.org.orgId),
    getDashboardStats(session.org.orgId, onlyMine ? session.userId : undefined)
  ]);
  const firstName = (session.fullName || "").split(" ")[0];
  const dueNow = followUps.overdue.length + followUps.today.length;
  const cards = [
    { label: "Calls due today", value: dueNow, hint: followUps.overdue.length ? `${followUps.overdue.length} overdue` : "All on time", icon: CalendarClock, href: "#due", alert: followUps.overdue.length > 0 },
    { label: "Open leads", value: stats.openLeads, hint: `${stats.newThisWeek} new this week`, icon: Users, href: "/dashboard/leads" },
    { label: "Active listings", value: stats.activeListings, hint: stats.websiteLeadsThisWeek ? `${stats.websiteLeadsThisWeek} site enquiries this week` : "Sale and rent", icon: Building2, href: "/dashboard/properties" },
    { label: "Won this month", value: stats.wonThisMonth, hint: "Deals closed", icon: Trophy, href: "/dashboard/leads?status=won" }
  ];
  const sender = { name: session.fullName || "your broker", orgName: session.org.orgName };

  const groups = [
    { key: "overdue", title: "Overdue", tone: "text-rose-600 dark:text-rose-300", leads: followUps.overdue, when: "date" },
    { key: "today", title: "Due today", tone: "text-[color:var(--brand)]", leads: followUps.today, when: "time" },
    { key: "uncalled", title: "New leads, not called yet", tone: "text-[color:var(--foreground)]", leads: followUps.uncalled, when: "created" },
    { key: "upcoming", title: "Next 7 days", tone: "text-[color:var(--muted-foreground)]", leads: followUps.upcoming, when: "date" }
  ] as const;
  const nothingToDo = groups.every((g) => g.leads.length === 0);

  const whenLabel = (lead: LeadListItem, when: (typeof groups)[number]["when"]) =>
    when === "time"
      ? formatTime(lead.next_follow_up_at!)
      : when === "created"
        ? `Added ${formatDate(lead.created_at)}`
        : formatDate(lead.next_follow_up_at);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{firstName ? `Hi ${firstName}` : "Today"}</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">{formatToday()}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {session.canSeeAllLeads ? (
            <div className="flex overflow-hidden rounded-lg border border-[color:var(--border)] text-sm">
              <Link href="/dashboard" className={`px-3 py-2 ${!onlyMine ? "bg-[color:var(--surface-muted)] font-semibold" : ""}`}>
                Everyone
              </Link>
              <Link href="/dashboard?mine=1" className={`px-3 py-2 ${onlyMine ? "bg-[color:var(--surface-muted)] font-semibold" : ""}`}>
                Mine
              </Link>
            </div>
          ) : null}
          <Link href="/dashboard/leads/new" className="btn-primary">
            <Plus className="h-4 w-4" />
            Add lead
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(({ label, value, hint, icon: Icon, href, alert }) => (
          <Link key={label} href={href} className="surface-panel block p-4 transition hover:border-[color:var(--border-strong)]">
            <div className="flex items-center justify-between">
              <p className="text-sm text-[color:var(--muted-foreground)]">{label}</p>
              <Icon className="h-4 w-4 text-[color:var(--brand)]" />
            </div>
            <p className="mt-1 font-heading text-3xl font-semibold">{value}</p>
            <p className={`text-xs ${alert ? "font-medium text-rose-600 dark:text-rose-300" : "text-[color:var(--muted-foreground)]"}`}>{hint}</p>
          </Link>
        ))}
      </div>

      <div id="due" className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {nothingToDo ? (
            <section className="surface-panel text-center">
              <p className="font-semibold">Nothing due. </p>
              <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">
                Add a lead, or import your list from a spreadsheet, and set a follow-up date. It will show up here on the day.
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <Link href="/dashboard/leads/new" className="btn-primary">
                  Add lead
                </Link>
                <Link href="/dashboard/leads/import" className="btn-secondary">
                  Import CSV
                </Link>
              </div>
            </section>
          ) : null}

          {groups.map((group) =>
            group.leads.length === 0 ? null : (
              <section key={group.key} className="surface-panel p-0">
                <h2 className={`border-b border-[color:var(--border)] px-4 py-2.5 text-sm font-semibold ${group.tone}`}>
                  {group.title} <span className="font-normal text-[color:var(--muted-foreground)]">({group.leads.length})</span>
                </h2>
                <ul className="divide-y divide-[color:var(--border)]">
                  {group.leads.map((lead) => {
                    const requirement = describeRequirement(primaryRequirement(lead));
                    return (
                      <li key={lead.id} className="space-y-3 px-4 py-3">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">
                              <Link href={`/dashboard/leads/${lead.id}`} className="hover:text-[color:var(--brand)]">
                                {lead.full_name}
                              </Link>
                              <span className="ml-2 text-xs font-normal text-[color:var(--muted-foreground)]">
                                {whenLabel(lead, group.when)} · {labelFor("status", lead.status)}
                                {lead.source ? ` · ${labelFor("source", lead.source)}` : ""}
                              </span>
                            </p>
                            {requirement ? <p className="mt-0.5 text-sm">{requirement}</p> : null}
                          </div>
                          <ContactButtons phone={lead.phone} name={lead.full_name} sender={sender} />
                        </div>
                        <LogInteractionForm leadId={lead.id} collapsible />
                      </li>
                    );
                  })}
                </ul>
              </section>
            )
          )}
        </div>

        <aside>
          <section className="surface-panel p-0">
            <h2 className="border-b border-[color:var(--border)] px-4 py-2.5 text-sm font-semibold">Site visits today</h2>
            {visits.length === 0 ? (
              <p className="px-4 py-3 text-sm text-[color:var(--muted-foreground)]">No visits today.</p>
            ) : (
              <ul className="divide-y divide-[color:var(--border)]">
                {visits.map((visit) => (
                  <li key={visit.id} className="px-4 py-3 text-sm">
                    <p className="font-semibold">{formatTime(visit.scheduled_for)}</p>
                    {visit.properties ? <p className="mt-0.5">{visit.properties.title}</p> : null}
                    {visit.leads ? (
                      <Link href={`/dashboard/leads/${visit.leads.id}`} className="text-[color:var(--muted-foreground)] hover:text-[color:var(--brand)]">
                        {visit.leads.full_name}
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
