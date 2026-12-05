import { labelFor } from "@/lib/leads/constants";

const tones: Record<string, string> = {
  new: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-200",
  contacted: "bg-[color:var(--brand-soft)] text-[color:var(--brand-strong)]",
  follow_up: "bg-[color:var(--brand-soft)] text-[color:var(--brand-strong)]",
  visit_scheduled: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-200",
  negotiation: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200",
  won: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200",
  lost: "bg-zinc-200 text-zinc-700 dark:bg-zinc-500/20 dark:text-zinc-300"
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`status-pill ${tones[status] ?? ""}`}>{labelFor("status", status)}</span>;
}
