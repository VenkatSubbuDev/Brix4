import { labelFor, scoreBand } from "@/lib/leads/constants";

const tones: Record<string, string> = {
  new: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-200",
  contacted: "bg-[color:var(--brand-soft)] text-[color:var(--brand-strong)]",
  qualified: "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-200",
  follow_up: "bg-[color:var(--brand-soft)] text-[color:var(--brand-strong)]",
  visit_scheduled: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-200",
  negotiation: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200",
  won: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200",
  lost: "bg-zinc-200 text-zinc-700 dark:bg-zinc-500/20 dark:text-zinc-300"
};

/** "Hot 75" / "Warm 45" / "Cold 20" from the lead score. */
export function ScoreBadge({ score }: { score: number | null | undefined }) {
  if (!score) return null;
  const band = scoreBand(score);
  const tone =
    band.tone === "hot"
      ? "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200"
      : band.tone === "warm"
        ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200"
        : "bg-zinc-100 text-zinc-700 dark:bg-zinc-500/20 dark:text-zinc-300";
  return (
    <span className={`status-pill ${tone}`} title="Lead score out of 100">
      {band.label} {score}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={`status-pill ${tones[status] ?? ""}`}>{labelFor("status", status)}</span>;
}
