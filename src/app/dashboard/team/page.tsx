import Link from "next/link";
import { notFound } from "next/navigation";
import { InviteForm, InviteLink, ReassignForm, RemoveForm, RoleForm } from "@/components/team/team-forms";
import { requestTime, timeAgo } from "@/lib/admin";
import { ROLE_LABELS } from "@/lib/leads/constants";
import { getSession } from "@/lib/session";
import { PERIODS, countUnassignedLeads, getOpenInvites, getTeamPerformance } from "@/lib/team";
import { cancelInvite } from "@/lib/team-actions";

function inviteUrl(token: string) {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "localhost:3000";
  return `${root.startsWith("localhost") ? "http" : "https"}://${root}/join/${token}`;
}

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const session = await getSession();
  if (!session.canSeeAllLeads) notFound();
  const { days: daysParam } = await searchParams;
  const days = PERIODS.some((p) => p.value === daysParam) ? Number(daysParam) : 7;
  const now = requestTime();
  const [members, invites, unassigned] = await Promise.all([
    getTeamPerformance(session.org.orgId, days, now),
    getOpenInvites(session.org.orgId),
    countUnassignedLeads(session.org.orgId)
  ]);
  const isOwner = session.org.role === "owner";
  const totals = members.reduce(
    (t, m) => ({ calls: t.calls + m.calls, overdue: t.overdue + m.overdue, won: t.won + m.won, open: t.open + m.open_leads }),
    { calls: 0, overdue: 0, won: 0, open: 0 }
  );
  const name = (m: (typeof members)[number]) => m.full_name || m.email || "Team member";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Team</h1>
          <p className="text-sm text-[color:var(--muted-foreground)]">Who is working on what, and who needs help.</p>
        </div>
        <div className="flex overflow-hidden rounded-lg border border-[color:var(--border)] text-sm">
          {PERIODS.map((p) => (
            <Link
              key={p.value}
              href={`/dashboard/team?days=${p.value}`}
              className={`px-3 py-2 ${Number(p.value) === days ? "bg-[color:var(--surface-muted)] font-semibold" : ""}`}
            >
              {p.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "People", value: members.length },
          { label: `Calls logged · ${days} days`, value: totals.calls },
          { label: "Overdue follow-ups", value: totals.overdue, alert: totals.overdue > 0 },
          { label: `Deals won · ${days} days`, value: totals.won }
        ].map((s) => (
          <div key={s.label} className="surface-panel">
            <p className="text-xs text-[color:var(--muted-foreground)]">{s.label}</p>
            <p className={`mt-1 font-heading text-2xl font-semibold ${s.alert ? "text-rose-600 dark:text-rose-300" : ""}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <section className="surface-panel overflow-x-auto p-0">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="border-b border-[color:var(--border)] text-left text-xs text-[color:var(--muted-foreground)]">
            <tr>
              <th className="px-4 py-2.5 font-medium">Person</th>
              <th className="px-3 py-2.5 font-medium">Role</th>
              <th className="px-3 py-2.5 text-right font-medium">Open leads</th>
              <th className="px-3 py-2.5 text-right font-medium">Due today</th>
              <th className="px-3 py-2.5 text-right font-medium">Overdue</th>
              <th className="px-3 py-2.5 text-right font-medium">Calls (connected)</th>
              <th className="px-3 py-2.5 text-right font-medium">WhatsApps</th>
              <th className="px-3 py-2.5 text-right font-medium">Visits done</th>
              <th className="px-3 py-2.5 text-right font-medium">Won</th>
              <th className="px-3 py-2.5 font-medium">Last active</th>
              {isOwner ? <th className="px-3 py-2.5" /> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-[color:var(--border)]">
            {members.map((m) => (
              <tr key={m.user_id}>
                <td className="px-4 py-3">
                  <Link href={`/dashboard/leads?assignee=${m.user_id}`} className="font-semibold hover:text-[color:var(--brand)]">
                    {name(m)}
                    {m.user_id === session.userId ? <span className="ml-1 font-normal text-[color:var(--muted-foreground)]">(you)</span> : null}
                  </Link>
                  {m.full_name && m.email ? <p className="text-xs text-[color:var(--muted-foreground)]">{m.email}</p> : null}
                </td>
                <td className="px-3 py-3">
                  {isOwner && m.user_id !== session.userId ? <RoleForm userId={m.user_id} role={m.role} /> : ROLE_LABELS[m.role] ?? m.role}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{m.open_leads}</td>
                <td className="px-3 py-3 text-right tabular-nums">{m.due_today}</td>
                <td className={`px-3 py-3 text-right tabular-nums ${m.overdue ? "font-semibold text-rose-600 dark:text-rose-300" : ""}`}>{m.overdue}</td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {m.calls} <span className="text-[color:var(--muted-foreground)]">({m.connected_calls})</span>
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{m.whatsapps}</td>
                <td className="px-3 py-3 text-right tabular-nums">{m.visits_done}</td>
                <td className="px-3 py-3 text-right tabular-nums">{m.won}</td>
                <td className="px-3 py-3 text-xs text-[color:var(--muted-foreground)]">
                  {timeAgo(m.last_seen_at, now)}
                  {m.last_city ? <span className="block">{m.last_city}</span> : null}
                </td>
                {isOwner ? (
                  <td className="px-3 py-3 text-right">{m.user_id !== session.userId ? <RemoveForm userId={m.user_id} name={name(m)} /> : null}</td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="surface-panel space-y-4">
          <div>
            <h2 className="font-semibold">Invite someone</h2>
            <p className="text-sm text-[color:var(--muted-foreground)]">
              Create an invite and send the link on WhatsApp. They sign up or log in with that email and join your agency.
              Telecallers and field agents see only the leads assigned to them.
            </p>
          </div>
          <InviteForm isOwner={isOwner} agency={session.org.orgName} />
          {invites.length ? (
            <div className="space-y-2">
              <h3 className="text-sm font-medium">Waiting to join</h3>
              <ul className="divide-y divide-[color:var(--border)] rounded-lg border border-[color:var(--border)]">
                {invites.map((i) => (
                  <li key={i.id} className="space-y-2 px-3 py-2.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        <span className="font-medium">{i.email}</span>
                        <span className="text-[color:var(--muted-foreground)]"> · {ROLE_LABELS[i.role] ?? i.role} · {timeAgo(i.created_at, now)}</span>
                      </span>
                      <form action={cancelInvite}>
                        <input type="hidden" name="id" value={i.id} />
                        <button type="submit" className="text-xs text-rose-600 hover:underline">
                          Cancel
                        </button>
                      </form>
                    </div>
                    <InviteLink link={inviteUrl(i.token)} agency={session.org.orgName} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <section className="surface-panel space-y-4">
          <div>
            <h2 className="font-semibold">Share out leads</h2>
            <p className="text-sm text-[color:var(--muted-foreground)]">
              {unassigned
                ? `${unassigned} open lead${unassigned === 1 ? " has" : "s have"} nobody assigned. `
                : "Every open lead has someone assigned. "}
              Move open leads when someone is on leave, overloaded or leaves the team. Won and lost leads stay where they are.
            </p>
          </div>
          <ReassignForm members={members.map((m) => ({ id: m.user_id, name: name(m), open: m.open_leads }))} unassigned={unassigned} />
        </section>
      </div>
    </div>
  );
}
