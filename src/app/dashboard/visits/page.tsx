import Link from "next/link";
import { CalendarCheck, MapPin, Phone } from "lucide-react";
import { VisitOutcomeForm } from "@/components/visits/visit-forms";
import { requestTime } from "@/lib/admin";
import { formatDateTime } from "@/lib/format";
import { getTeam } from "@/lib/leads/queries";
import { getSession } from "@/lib/session";
import { FEEDBACK, VISIT_TABS, listVisits } from "@/lib/visits/queries";

const STATUS_LABEL = { scheduled: "Scheduled", completed: "Done", cancelled: "Cancelled", no_show: "No-show" } as const;

export default async function VisitsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await getSession();
  const { tab: tabParam } = await searchParams;
  const tab = VISIT_TABS.some((t) => t.value === tabParam) ? tabParam! : "upcoming";
  const now = new Date(requestTime());
  const [visits, team] = await Promise.all([listVisits(session.org.orgId, tab, now), getTeam(session.org.orgId)]);
  const names = new Map(team.map((m) => [m.userId, m.userId === session.userId ? "You" : m.name]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Site visits</h1>
        <p className="text-sm text-[color:var(--muted-foreground)]">
          Schedule a visit from a lead&apos;s page. After the visit, note how the buyer felt so the next call starts from there.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {VISIT_TABS.map((t) => (
          <Link
            key={t.value}
            href={`/dashboard/visits?tab=${t.value}`}
            className={`rounded-full border px-3 py-1.5 text-sm ${
              t.value === tab
                ? "border-[color:var(--brand)] bg-[color:var(--brand)] text-white"
                : "border-[color:var(--border)] hover:bg-[color:var(--surface-muted)]"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {visits.length === 0 ? (
        <section className="surface-panel flex flex-col items-center gap-2 py-10 text-center">
          <CalendarCheck className="h-8 w-8 text-[color:var(--muted-foreground)]" />
          <p className="text-sm text-[color:var(--muted-foreground)]">
            {tab === "feedback" ? "No visits waiting for feedback." : "No visits here yet. Open a lead and use “Schedule a site visit”."}
          </p>
        </section>
      ) : (
        <ul className="surface-panel divide-y divide-[color:var(--border)] p-0">
          {visits.map((v) => {
            const past = new Date(v.scheduled_for).getTime() < now.getTime();
            return (
              <li key={v.id} className="grid gap-3 px-4 py-3.5 sm:grid-cols-[180px_1fr_auto] sm:items-start">
                <div>
                  <p className="font-semibold">{formatDateTime(v.scheduled_for)}</p>
                  <p className={`text-xs ${v.status === "scheduled" && past ? "text-rose-600 dark:text-rose-300" : "text-[color:var(--muted-foreground)]"}`}>
                    {v.status === "scheduled" && past ? "Needs feedback" : STATUS_LABEL[v.status]}
                    {v.assigned_to ? ` · ${names.get(v.assigned_to) ?? "Team member"}` : ""}
                  </p>
                </div>
                <div className="min-w-0 space-y-1 text-sm">
                  {v.leads ? (
                    <p>
                      <Link href={`/dashboard/leads/${v.leads.id}`} className="font-semibold hover:text-[color:var(--brand)]">
                        {v.leads.full_name}
                      </Link>
                      {v.leads.phone ? (
                        <a href={`tel:${v.leads.phone}`} className="ml-2 inline-flex items-center gap-1 text-[color:var(--muted-foreground)]">
                          <Phone className="h-3.5 w-3.5" /> {v.leads.phone}
                        </a>
                      ) : null}
                    </p>
                  ) : null}
                  {v.properties ? (
                    <p className="flex items-center gap-1 text-[color:var(--muted-foreground)]">
                      <MapPin className="h-3.5 w-3.5" />
                      <Link href={`/dashboard/properties/${v.properties.id}`} className="hover:text-[color:var(--brand)]">
                        {v.properties.title}
                      </Link>
                      {v.properties.locality ? ` · ${v.properties.locality}` : ""}
                    </p>
                  ) : null}
                  {v.notes ? <p className="text-[color:var(--muted-foreground)]">{v.notes}</p> : null}
                  {v.feedback ? (
                    <p>
                      <span className="font-medium">{FEEDBACK.find((f) => f.value === v.feedback)?.label}</span>
                      {v.feedback_reason ? <span className="text-[color:var(--muted-foreground)]"> · {v.feedback_reason}</span> : null}
                    </p>
                  ) : null}
                </div>
                <div className="sm:max-w-xs">{v.status === "scheduled" ? <VisitOutcomeForm visitId={v.id} /> : null}</div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
