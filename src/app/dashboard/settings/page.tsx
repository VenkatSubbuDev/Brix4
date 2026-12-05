const settingsSections = [
  {
    title: "Agency profile",
    copy: "Your agency name, logo, RERA agent number and the WhatsApp number buyers should message."
  },
  {
    title: "Team",
    copy: "Add telecallers and field agents, and choose who sees which leads."
  },
  {
    title: "Reminders",
    copy: "Choose when you get reminded about follow-ups and site visits."
  },
  {
    title: "Plan",
    copy: "You're on the free pilot plan."
  }
];

export default function SettingsPage() {
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Settings</h1>

      <div className="surface-panel divide-y divide-[color:var(--border)] p-0">
        {settingsSections.map((section) => (
          <div key={section.title} className="px-5 py-4">
            <h2 className="font-semibold">{section.title}</h2>
            <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">{section.copy}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
