import { Trash2 } from "lucide-react";
import { CampaignForm } from "@/components/campaign-form";
import { deleteCampaign } from "@/lib/campaign-actions";
import { getCampaigns } from "@/lib/campaigns";
import { formatDate, formatINR } from "@/lib/format";
import { labelFor } from "@/lib/leads/constants";
import { getSession } from "@/lib/session";

export const metadata = { title: "Other ad spend · Brix4" };

// Today's date in India, for the form's default start date.
const todayInIndia = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

const perHead = (spent: number | null, n: number) => (spent && n ? formatINR(Math.round(spent / n)) : "—");

export default async function CampaignsPage() {
  const session = await getSession();
  const campaigns = await getCampaigns(session.org.orgId);
  const canManage = session.canSeeAllLeads;
  const spent = campaigns.reduce((n, c) => n + (c.budget ?? 0), 0);
  const leads = campaigns.reduce((n, c) => n + c.leads, 0);
  const won = campaigns.reduce((n, c) => n + c.won, 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Other ad spend</h1>
        <p className="text-sm text-[color:var(--muted-foreground)]">
          Note what you spend on 99acres, Facebook, Google and other ads. Brix4 counts the leads from that source while the campaign ran, and how many you won.
        </p>
      </div>

      {campaigns.length ? (
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ["Spent", formatINR(spent)],
            ["Leads", String(leads)],
            ["Cost per lead", perHead(spent, leads)],
            ["Cost per deal won", perHead(spent, won)]
          ].map(([k, v]) => (
            <div key={k} className="surface-panel">
              <dt className="text-xs text-[color:var(--muted-foreground)]">{k}</dt>
              <dd className="mt-1 text-xl font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <div className="surface-panel overflow-x-auto p-0">
        <table className="data-table min-w-[760px]">
          <thead>
            <tr>
              <th>Campaign</th>
              <th>Source</th>
              <th>Dates</th>
              <th className="text-right">Spent</th>
              <th className="text-right">Leads</th>
              <th className="text-right">Won</th>
              <th className="text-right">Per lead</th>
              <th className="text-right">Per win</th>
              {canManage ? <th /> : null}
            </tr>
          </thead>
          <tbody>
            {campaigns.map((c) => (
              <tr key={c.id}>
                <td>
                  <p className="font-semibold">{c.title}</p>
                  {c.notes ? <p className="text-xs text-[color:var(--muted-foreground)]">{c.notes}</p> : null}
                </td>
                <td>{labelFor("source", c.source)}</td>
                <td className="whitespace-nowrap text-xs">
                  {formatDate(c.started_on)} – {c.ended_on ? formatDate(c.ended_on) : <span className="status-pill">Running</span>}
                </td>
                <td className="text-right">{c.budget != null ? formatINR(c.budget) : "—"}</td>
                <td className="text-right">{c.leads}</td>
                <td className="text-right">{c.won}</td>
                <td className="text-right">{perHead(c.budget, c.leads)}</td>
                <td className="text-right">{perHead(c.budget, c.won)}</td>
                {canManage ? (
                  <td>
                    <form action={deleteCampaign}>
                      <input type="hidden" name="id" value={c.id} />
                      <button type="submit" aria-label={`Delete ${c.title}`} className="icon-btn">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </form>
                  </td>
                ) : null}
              </tr>
            ))}
            {campaigns.length === 0 ? (
              <tr>
                <td colSpan={canManage ? 9 : 8} className="py-6 text-center text-[color:var(--muted-foreground)]">
                  No campaigns yet.{canManage ? " Add your first one below." : ""}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {canManage ? (
        <section className="surface-panel space-y-3">
          <h2 className="text-sm font-semibold">Add a campaign</h2>
          <CampaignForm today={todayInIndia()} />
        </section>
      ) : null}
    </div>
  );
}
