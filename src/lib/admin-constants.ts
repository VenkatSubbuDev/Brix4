// Shared by admin pages and the (client) subscription form. Values match the CHECK constraints on organizations.

export const PLANS = [
  { value: "pilot", label: "Pilot" },
  { value: "basic", label: "Basic" },
  { value: "pro", label: "Pro" },
  { value: "enterprise", label: "Enterprise" }
] as const;

export const SUBSCRIPTION_STATUSES = [
  { value: "trial", label: "Trial", tone: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200" },
  { value: "active", label: "Active", tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" },
  { value: "past_due", label: "Payment due", tone: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" },
  { value: "suspended", label: "Suspended", tone: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200" },
  { value: "cancelled", label: "Cancelled", tone: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300" }
] as const;
