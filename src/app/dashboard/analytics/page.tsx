const reportCards = [
  { label: "Leads this month", value: "64", helper: "Facebook ads 22 · 99acres 18 · MagicBricks 11 · Others 13" },
  { label: "Leads that visited", value: "26 of 64", helper: "41% of this month's leads came for a site visit" },
  { label: "Visits that closed", value: "5 of 26", helper: "Token received on 5 properties" },
  { label: "Average days to close", value: "23 days", helper: "From first call to token, last 3 months" }
];

export default function AnalyticsPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Reports</h1>
        <p className="text-sm text-[color:var(--muted-foreground)]">How your leads turn into visits and deals.</p>
      </div>

      <p className="rounded-lg bg-[color:var(--accent-soft)] px-3 py-2 text-sm text-[color:var(--accent-strong)]">
        Sample data. This page isn&apos;t connected to your account yet.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        {reportCards.map((card) => (
          <div key={card.label} className="surface-panel">
            <p className="text-sm text-[color:var(--muted-foreground)]">{card.label}</p>
            <p className="mt-1 font-heading text-3xl font-semibold">{card.value}</p>
            <p className="mt-2 text-sm text-[color:var(--muted-foreground)]">{card.helper}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
