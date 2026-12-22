import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ContactButtons } from "@/components/leads/contact-buttons";
import { LeadForm } from "@/components/leads/lead-form";
import { LogInteractionForm } from "@/components/leads/log-interaction-form";
import { QualificationForm } from "@/components/leads/qualification-form";
import { ScoreBadge, StatusBadge } from "@/components/leads/status-badge";
import { StatusForm } from "@/components/leads/status-form";
import { WhatsAppTemplates } from "@/components/leads/whatsapp-templates";
import { ScheduleVisitForm, VisitOutcomeForm } from "@/components/visits/visit-forms";
import { formatDate, formatDateTime, formatINR, formatPhone, toIstInputValue } from "@/lib/format";
import { updateLead } from "@/lib/leads/actions";
import { labelFor } from "@/lib/leads/constants";
import { describeRequirement } from "@/lib/leads/describe";
import { getLead, getPropertyOptions, getTeam, primaryRequirement } from "@/lib/leads/queries";
import { getOrgProfile, getTemplates } from "@/lib/org";
import { getMatchingProperties } from "@/lib/properties/queries";
import { getSession } from "@/lib/session";
import { agentSiteUrl, portalUrl } from "@/lib/site";
import { getLeadVisits } from "@/lib/visits/queries";
import { commission, dealStatusLabel } from "@/lib/deals/constants";
import { listDeals } from "@/lib/deals/queries";

/** "new → lost: Bought elsewhere" -> "New → Lost: Bought elsewhere". Only the stage names are relabelled. */
function formatStatusNote(note: string) {
  const [change, ...reason] = note.split(": ");
  const labelled = change
    .split(" → ")
    .map((s) => labelFor("status", s))
    .join(" → ");
  return [labelled, ...reason].join(": ");
}

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const [result, team, properties, org, { templates }, visits, deals] = await Promise.all([
    getLead(session.org.orgId, id),
    getTeam(session.org.orgId),
    getPropertyOptions(session.org.orgId),
    getOrgProfile(session.org.orgId),
    getTemplates(session.org.orgId),
    getLeadVisits(session.org.orgId, id),
    listDeals(session.org.orgId, { leadId: id }).catch(() => [])
  ]);
  if (!result) notFound();

  const { lead, interactions } = result;
  const requirement = primaryRequirement(lead);
  const names = new Map(team.map((m) => [m.userId, m.userId === session.userId ? "You" : m.name]));
  const sender = { name: session.fullName || "your broker", orgName: session.org.orgName };
  const matches = requirement ? (await getMatchingProperties(session.org.orgId, requirement)).slice(0, 8) : [];

  const facts: [string, React.ReactNode][] = [
    ["Phone", formatPhone(lead.phone) || "—"],
    ["Email", lead.email || "—"],
    ["Source", labelFor("source", lead.source)],
    ["Assigned to", lead.assigned_to ? (names.get(lead.assigned_to) ?? "—") : "Not assigned"],
    ["Next follow-up", formatDateTime(lead.next_follow_up_at)],
    ["Last contacted", formatDateTime(lead.last_contacted_at)],
    ["Interested in", lead.properties?.title ?? "—"],
    ["Looking for", describeRequirement(requirement) || "—"],
    ["Added", formatDate(lead.created_at)]
  ];

  return (
    <div className="space-y-5">
      <Link href="/dashboard/leads" className="inline-flex items-center gap-1 text-sm font-medium text-[color:var(--brand)]">
        <ChevronLeft className="h-4 w-4" />
        Leads
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-2xl font-semibold tracking-tight">{lead.full_name}</h1>
            <StatusBadge status={lead.status} />
            <ScoreBadge score={lead.lead_score} />
          </div>
          {lead.status === "lost" && lead.lost_reason ? (
            <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">Lost: {lead.lost_reason}</p>
          ) : null}
        </div>
        <ContactButtons phone={lead.phone} name={lead.full_name} sender={sender} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="surface-panel">
            <h2 className="font-semibold">Log what happened</h2>
            <div className="mt-3">
              <LogInteractionForm leadId={lead.id} />
            </div>
          </section>

          <section className="surface-panel p-0">
            <h2 className="border-b border-[color:var(--border)] px-4 py-2.5 font-semibold">Timeline</h2>
            {interactions.length === 0 ? (
              <p className="px-4 py-3 text-sm text-[color:var(--muted-foreground)]">Nothing logged yet.</p>
            ) : (
              <ol className="divide-y divide-[color:var(--border)]">
                {interactions.map((i) => (
                  <li key={i.id} className="px-4 py-3 text-sm">
                    <p>
                      <span className="font-semibold">{i.kind === "status_change" ? "Stage changed" : labelFor("kind", i.kind)}</span>
                      {i.outcome ? ` · ${labelFor("outcome", i.outcome)}` : ""}
                      <span className="text-[color:var(--muted-foreground)]">
                        {" "}
                        · {formatDateTime(i.created_at)}
                        {i.created_by ? ` · ${names.get(i.created_by) ?? "Former team member"}` : ""}
                      </span>
                    </p>
                    {i.properties ? (
                      <Link href={`/dashboard/properties/${i.properties.id}`} className="mt-0.5 block font-medium text-[color:var(--brand)] hover:underline">
                        {i.properties.title}
                      </Link>
                    ) : null}
                    {i.note ? (
                      <p className="mt-0.5 whitespace-pre-line">
                        {i.kind === "status_change" ? formatStatusNote(i.note) : i.note}
                      </p>
                    ) : null}
                    {i.next_follow_up_at ? (
                      <p className="mt-0.5 text-[color:var(--muted-foreground)]">Follow up {formatDateTime(i.next_follow_up_at)}</p>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <details className="surface-panel">
            <summary className="cursor-pointer font-semibold">Edit details</summary>
            <div className="mt-4">
              <LeadForm
                action={updateLead.bind(null, lead.id)}
                team={team}
                properties={properties}
                currentUserId={session.userId}
                canAssign={session.canSeeAllLeads}
                lead={lead}
                requirement={requirement}
                followUpInputValue={toIstInputValue(lead.next_follow_up_at)}
                submitLabel="Save changes"
              />
            </div>
          </details>
        </div>

        <aside className="space-y-6">
          <section className="surface-panel">
            <StatusForm leadId={lead.id} status={lead.status} />
          </section>

          <section className="surface-panel">
            <QualificationForm
              key={`${lead.lead_score}-${lead.timeline}-${lead.intent_level}`}
              leadId={lead.id}
              initial={{
                budget_confirmed: lead.budget_confirmed,
                location_confirmed: lead.location_confirmed,
                funds_ready: lead.funds_ready,
                timeline: lead.timeline,
                intent_level: lead.intent_level
              }}
            />
          </section>

          <section className="surface-panel space-y-3">
            <h2 className="font-semibold">Site visits</h2>
            {visits.length ? (
              <ul className="space-y-3 text-sm">
                {visits.map((v) => (
                  <li key={v.id} className="space-y-1.5 border-b border-[color:var(--border)] pb-3 last:border-0 last:pb-0">
                    <p className="font-medium">
                      {formatDateTime(v.scheduled_for)}
                      <span className="font-normal text-[color:var(--muted-foreground)]">
                        {" "}
                        · {v.status === "completed" ? "Done" : v.status === "no_show" ? "No-show" : v.status === "cancelled" ? "Cancelled" : "Scheduled"}
                      </span>
                    </p>
                    {v.properties ? <p className="text-[color:var(--muted-foreground)]">{v.properties.title}</p> : null}
                    {v.feedback_reason ? <p>{v.feedback_reason}</p> : null}
                    {v.status === "scheduled" ? <VisitOutcomeForm visitId={v.id} /> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            <details className="group" open={visits.length === 0}>
              <summary className="cursor-pointer text-sm font-medium text-[color:var(--brand)]">Schedule a site visit</summary>
              <div className="mt-3">
                <ScheduleVisitForm leadId={lead.id} properties={properties} defaultPropertyId={matches[0]?.id ?? lead.properties?.id ?? null} />
              </div>
            </details>
          </section>

          <section className="surface-panel space-y-3">
            <h2 className="font-semibold">Deals</h2>
            {deals.length ? (
              <ul className="space-y-2 text-sm">
                {deals.map((d) => {
                  const c = commission(d);
                  return (
                    <li key={d.id}>
                      <Link href={`/dashboard/deals/${d.id}`} className="font-medium hover:text-[color:var(--brand)]">
                        {dealStatusLabel(d.status)}
                        {d.deal_value != null ? ` · ${formatINR(d.deal_value)}` : ""}
                      </Link>
                      <p className="text-xs text-[color:var(--muted-foreground)]">
                        {d.properties?.title ?? "Property not in Brix4"}
                        {c.ours != null ? ` · your commission ${formatINR(c.ours)}` : ""}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <Link href={`/dashboard/deals/new?lead=${lead.id}${lead.properties?.id ? `&property=${lead.properties.id}` : ""}`} className="text-sm font-medium text-[color:var(--brand)]">
              Record a deal
            </Link>
          </section>

          {lead.phone ? (
            <section className="surface-panel space-y-3">
              <h2 className="font-semibold">Send a WhatsApp message</h2>
              <WhatsAppTemplates
                leadId={lead.id}
                phone={lead.phone}
                leadName={lead.full_name}
                agent={session.fullName || session.org.orgName}
                agency={session.org.orgName}
                property={lead.properties?.title}
                site={org?.slug ? agentSiteUrl(org.slug) : null}
                templates={templates}
                requirement={requirement}
                listings={matches.map((p) => ({ id: p.id, title: p.title, price: p.price, listing_kind: p.listing_kind, locality: p.locality, link: p.is_public ? portalUrl(`/property/${p.id}`) : null }))}
              />
            </section>
          ) : null}

          <section className="surface-panel p-0">
            <h2 className="border-b border-[color:var(--border)] px-4 py-2.5 text-sm font-semibold">
              Matching listings <span className="font-normal text-[color:var(--muted-foreground)]">({matches.length})</span>
            </h2>
            {matches.length === 0 ? (
              <p className="px-4 py-3 text-sm text-[color:var(--muted-foreground)]">
                {requirement ? "None of your available listings fit yet." : "Add what they're looking for (Edit details) to see matching listings."}
              </p>
            ) : (
              <ul className="divide-y divide-[color:var(--border)]">
                {matches.map((p) => (
                  <li key={p.id} className="px-4 py-2.5 text-sm">
                    <Link href={`/dashboard/properties/${p.id}`} className="font-medium hover:text-[color:var(--brand)]">
                      {p.title}
                    </Link>
                    <p className="text-xs text-[color:var(--muted-foreground)]">
                      {formatINR(p.price)}
                      {p.listing_kind === "rent" ? "/mo" : ""} · {[p.locality, p.city].filter(Boolean).join(", ")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="surface-panel">
            <dl className="space-y-2.5 text-sm">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-[color:var(--muted-foreground)]">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {lead.notes ? (
              <div className="mt-4 border-t border-[color:var(--border)] pt-3 text-sm">
                <p className="text-xs text-[color:var(--muted-foreground)]">Notes</p>
                <p className="whitespace-pre-line">{lead.notes}</p>
              </div>
            ) : null}
          </section>
        </aside>
      </div>
    </div>
  );
}
