// Keeping a listing true: still available, sold or rented, and free from a date. Pure: shared by the website and the
// app, so keep this file free of imports. The database side is supabase/migrations/20261230000000.

/** Days after which we ask "still available?". Same number as queue_listing_checks. */
export const CHECK_AFTER_DAYS = 15;

export type AvailabilityFields = {
  status: string;
  is_public: boolean;
  listing_kind: string;
  available_from: string | null;
  confirmed_at: string;
  freshness_asks: number;
  stale_hidden_at: string | null;
};
export const AVAILABILITY_COLUMNS = "available_from, confirmed_at, freshness_asks, stale_hidden_at";

export type AvailabilityChoice = "still" | "sold" | "rented" | "show";

/** Today in India as 2026-12-25. */
export const istToday = (now = new Date()) => new Date(now.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

const isDate = (v: string | null | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** What to save for a choice. `freeFrom`: the day the tenant leaves, for a rented home. */
export function availabilityUpdate(choice: AvailabilityChoice, freeFrom?: string | null) {
  if (choice === "still") return { is_public: true };
  if (choice === "show") return { status: "available", is_public: true };
  if (choice === "sold") return { status: "sold", available_from: null };
  return { status: "rented", available_from: isDate(freeFrom) ? freeFrom : null };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function shortDate(date: string, today = istToday()) {
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}${String(y) === today.slice(0, 4) ? "" : ` ${y}`}`;
}

/** "Available from 25 Feb" when that day is still to come, else null (free now, or no date). */
export function availableFromLabel(date: string | null | undefined, today = istToday()) {
  return isDate(date) && date > today ? `Available from ${shortDate(date, today)}` : null;
}

/** Where a listing stands, in the words its owner sees, and what they can do about it. */
export function availabilityState(l: AvailabilityFields, now = new Date()): { label: string; note: string | null; ask: boolean; choices: AvailabilityChoice[] } {
  const today = istToday(now);
  const close: AvailabilityChoice = l.listing_kind === "rent" ? "rented" : "sold";
  if (l.status === "sold") return { label: "Sold", note: null, ask: false, choices: ["show"] };
  if (l.status === "rented") {
    return { label: "Rented", note: isDate(l.available_from) ? `Free from ${shortDate(l.available_from, today)}` : null, ask: false, choices: ["show"] };
  }
  if (l.status !== "available") return { label: "Not on Brix4", note: null, ask: false, choices: [] };
  if (!l.is_public) {
    return {
      label: "Hidden",
      note: l.stale_hidden_at ? "We asked twice if it is still available and got no answer, so we hid it." : null,
      ask: !!l.stale_hidden_at,
      choices: ["show", close]
    };
  }
  const ask = l.freshness_asks > 0 || now.getTime() - Date.parse(l.confirmed_at) > CHECK_AFTER_DAYS * 86400000;
  return { label: "On Brix4", note: availableFromLabel(l.available_from, today), ask, choices: ask ? ["still", close] : [close] };
}

export const CHOICE_LABELS: Record<AvailabilityChoice, string> = {
  still: "Still available",
  sold: "Mark sold",
  rented: "Mark rented",
  show: "Show again"
};

/** Move-in choices in search. */
export const MOVE_IN = [
  { value: "now", label: "Ready now", days: 0 },
  { value: "1m", label: "Within 1 month", days: 30 },
  { value: "3m", label: "Within 3 months", days: 90 }
] as const;
export type MoveIn = (typeof MOVE_IN)[number]["value"];

/** The last acceptable date for a move-in choice, for portal_search. */
export function moveInBy(value: string | null | undefined, now = new Date()) {
  const m = MOVE_IN.find((o) => o.value === value);
  return m ? istToday(new Date(now.getTime() + m.days * 86400000)) : null;
}
