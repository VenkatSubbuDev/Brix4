import { campaignRows } from "@/lib/mock-data";

export default function CampaignsPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Ad campaigns</h1>
        <p className="text-sm text-[color:var(--muted-foreground)]">
          Track what you spend on Facebook and Google ads and how many leads each one brings in.
        </p>
      </div>

      <p className="rounded-lg bg-[color:var(--accent-soft)] px-3 py-2 text-sm text-[color:var(--accent-strong)]">
        Sample data. This page isn&apos;t connected to your account yet.
      </p>

      <div className="surface-panel overflow-x-auto p-0">
        <table className="data-table min-w-[640px]">
          <thead>
            <tr>
              <th>Campaign</th>
              <th>Platform</th>
              <th className="text-right">Budget</th>
              <th className="text-right">Leads</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {campaignRows.map((campaign) => (
              <tr key={campaign.title}>
                <td className="font-semibold">{campaign.title}</td>
                <td>{campaign.platform}</td>
                <td className="text-right">{campaign.budget}</td>
                <td className="text-right">{campaign.leads}</td>
                <td>
                  <span className="status-pill">{campaign.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
