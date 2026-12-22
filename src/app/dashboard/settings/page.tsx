import { ExternalLink } from "lucide-react";
import { CopyAddress } from "@/components/lead-sources";
import { ProfilePhotoForm } from "@/components/profile/photo-form";
import { AgencyProfileForm, NewTemplateForm } from "@/components/settings-forms";
import { getInboundKey, getOrgProfile, getTemplates } from "@/lib/org";
import { deleteTemplate, rotateInboundKey } from "@/lib/settings-actions";
import { getSession } from "@/lib/session";
import { agentSiteUrl, appUrl } from "@/lib/site";

// How to get each portal's leads into Brix4 automatically.
const SOURCES = [
  {
    name: "99acres, MagicBricks, Housing.com",
    how: "These send each new lead to your email. Forward those emails to the address above with a free email-to-webhook tool (Zapier Email Parser, Make or Pabbly). If your portal account manager offers \"CRM integration\" or a lead push API, give them the address above with ?source=99acres (or magicbricks / housing) at the end."
  },
  {
    name: "Facebook and Instagram lead ads",
    how: "In Zapier or Make, use \"New lead in Facebook Lead Ads\" and send it to the address above as a webhook (POST). Add ?source=facebook at the end."
  },
  {
    name: "Your own website or landing page",
    how: "Post the form to the address above with name, phone, email and message fields."
  },
  {
    name: "NoBroker",
    how: "NoBroker connects owners and tenants without brokers, so it has no lead feed for agents. Add those enquiries by hand or with CSV import."
  }
];

export default async function SettingsPage() {
  const session = await getSession();
  const canManage = session.canSeeAllLeads;
  const [org, { templates, saved }, inboundKey] = await Promise.all([
    getOrgProfile(session.org.orgId),
    getTemplates(session.org.orgId),
    canManage ? getInboundKey(session.org.orgId) : null
  ]);
  if (!org) throw new Error("Agency not found.");

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Settings</h1>

      <section id="profile" className="surface-panel space-y-3">
        <h2 className="font-semibold">Your photo</h2>
        <ProfilePhotoForm userId={session.userId} name={session.fullName || session.email || "You"} url={session.avatarUrl} />
      </section>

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

      {inboundKey ? (
        <section id="lead-sources" className="surface-panel space-y-4">
          <div>
            <h2 className="font-semibold">Get leads from 99acres, MagicBricks and ads automatically</h2>
            <p className="text-sm text-[color:var(--muted-foreground)]">
              Leads sent to this address appear in Leads, due for a call right away. The same phone number is never added twice.
              Keep it private: anyone with it can add leads.
            </p>
          </div>
          <CopyAddress url={appUrl(`/api/inbound/${inboundKey}`)} />
          <ul className="space-y-3 text-sm">
            {SOURCES.map((s) => (
              <li key={s.name}>
                <p className="font-medium">{s.name}</p>
                <p className="text-[color:var(--muted-foreground)]">{s.how}</p>
              </li>
            ))}
          </ul>
          <form action={rotateInboundKey}>
            <button type="submit" className="text-xs text-rose-600 hover:underline">
              Make a new address (the old one stops working)
            </button>
          </form>
        </section>
      ) : null}

      <section className="surface-panel space-y-1">
        <h2 className="font-semibold">Plan</h2>
        <p className="text-sm text-[color:var(--muted-foreground)]">
          You&apos;re on the free pilot plan{org.plan !== "pilot" ? ` (${org.plan})` : ""}. Paid plans come after the pilot; you&apos;ll hear first.
        </p>
      </section>
    </div>
  );
}
