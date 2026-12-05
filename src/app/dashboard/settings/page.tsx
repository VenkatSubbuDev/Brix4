import { ExternalLink } from "lucide-react";
import { AgencyProfileForm, NewTemplateForm } from "@/components/settings-forms";
import { getOrgProfile, getTemplates } from "@/lib/org";
import { deleteTemplate } from "@/lib/settings-actions";
import { getSession } from "@/lib/session";
import { agentSiteUrl } from "@/lib/site";

export default async function SettingsPage() {
  const session = await getSession();
  const [org, { templates, saved }] = await Promise.all([getOrgProfile(session.org.orgId), getTemplates(session.org.orgId)]);
  if (!org) throw new Error("Agency not found.");
  const canManage = session.canSeeAllLeads;

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Settings</h1>

      <section className="surface-panel space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-semibold">Agency and public site</h2>
            <p className="text-sm text-[color:var(--muted-foreground)]">What buyers see on your site and in WhatsApp messages.</p>
          </div>
          {org.slug ? (
            <a href={agentSiteUrl(org.slug)} target="_blank" rel="noopener noreferrer" className="btn-secondary text-sm">
              Open my site <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : null}
        </div>
        <AgencyProfileForm org={org} canEdit={session.org.role === "owner"} />
      </section>

      <section className="surface-panel space-y-4">
        <div>
          <h2 className="font-semibold">WhatsApp message templates</h2>
          <p className="text-sm text-[color:var(--muted-foreground)]">
            Pick one on a lead&apos;s page and it opens WhatsApp with the message filled in.
            {saved ? "" : " These are starter templates; add your own to replace them."}
          </p>
        </div>
        <ul className="divide-y divide-[color:var(--border)] rounded-lg border border-[color:var(--border)]">
          {templates.map((t) => (
            <li key={t.id} className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
              <div>
                <p className="font-medium">{t.name}</p>
                <p className="text-[color:var(--muted-foreground)]">{t.body}</p>
              </div>
              {saved && canManage ? (
                <form action={deleteTemplate.bind(null, t.id)}>
                  <button type="submit" className="text-xs text-rose-600 hover:underline">
                    Delete
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
        <NewTemplateForm />
      </section>

      <section className="surface-panel space-y-1">
        <h2 className="font-semibold">Plan</h2>
        <p className="text-sm text-[color:var(--muted-foreground)]">
          You&apos;re on the free pilot plan{org.plan !== "pilot" ? ` (${org.plan})` : ""}. Paid plans come after the pilot; you&apos;ll hear first.
        </p>
      </section>
    </div>
  );
}
