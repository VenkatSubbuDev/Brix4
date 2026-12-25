// Where Android's back button goes. Plain functions, so the rules can be tested without a phone.

export const EXIT_WINDOW_MS = 2000;

/** Tabs opened so far, the current one last. The home tab is always first, so back ends there before leaving. */
export function visitTab<T extends string>(history: T[], tab: T): T[] {
  const home = history[0];
  if (tab === home) return [home];
  return [home, ...history.slice(1).filter((t) => t !== tab), tab];
}

export type BackStep = "page" | "tab" | "warn" | "exit";

/** One back press: close the open page, else go to the previous tab, else warn once and then leave the app. */
export function backStep({ pages, tabs, warnedAt, now }: { pages: number; tabs: number; warnedAt: number | null; now: number }): BackStep {
  if (pages > 0) return "page";
  if (tabs > 1) return "tab";
  return warnedAt !== null && now - warnedAt <= EXIT_WINDOW_MS ? "exit" : "warn";
}
