// Pure helpers (no Supabase, no React Native) so they can be unit tested with `npm test`.
import { formatBudget, labelFor, normalizeIndianPhone, startOfIstDay } from "./shared";
import type { LeadListItem, Requirement } from "./types";

/** Split scheduled follow-ups into overdue / today / upcoming by IST day. */
export function groupFollowUps(leads: LeadListItem[], now = new Date()) {
  const todayStart = startOfIstDay(now).getTime();
  const tomorrowStart = startOfIstDay(now, 1).getTime();
  const at = (l: LeadListItem) => new Date(l.next_follow_up_at!).getTime();
  const scheduled = leads.filter((l) => l.next_follow_up_at);
  return {
    overdue: scheduled.filter((l) => at(l) < todayStart),
    today: scheduled.filter((l) => at(l) >= todayStart && at(l) < tomorrowStart),
    upcoming: scheduled.filter((l) => at(l) >= tomorrowStart)
  };
}

/** PostgREST `or` filter for the lead search box: name, email, or the last 10 digits of the phone. */
export function searchConditions(raw: string) {
  const q = raw.replace(/[,()%*\\]/g, " ").trim();
  if (!q) return null;
  const conditions = [`full_name.ilike.%${q}%`, `email.ilike.%${q}%`];
  const digits = q.replace(/\D/g, "");
  if (digits.length >= 4) conditions.push(`phone_normalized.ilike.%${digits.slice(-10)}%`);
  return conditions.join(",");
}

/** "3 BHK · Buy · ₹1.4–1.7 Cr · Whitefield, Varthur" (same as the web's describeRequirement). */
export function describeRequirement(r: Requirement | null | undefined) {
  if (!r) return "";
  const bhk =
    r.bhk_min && r.bhk_max && r.bhk_min !== r.bhk_max
      ? `${r.bhk_min}–${r.bhk_max} BHK`
      : r.bhk_min || r.bhk_max
        ? `${r.bhk_min ?? r.bhk_max} BHK`
        : "";
  const types = r.property_types
    .filter((t) => t !== "apartment")
    .map((t) => labelFor("propertyType", t))
    .join("/");
  return [bhk || types, r.intent === "rent" ? "Rent" : "Buy", formatBudget(r.budget_min, r.budget_max), r.localities.join(", ")]
    .filter(Boolean)
    .join(" · ");
}

export function primaryRequirement(lead: Pick<LeadListItem, "requirements">) {
  return lead.requirements.find((r) => r.is_active) ?? lead.requirements[0] ?? null;
}

/** Status-change notes are stored as "new → contacted[: reason]". */
export function formatStatusNote(note: string) {
  const [change, ...reason] = note.split(": ");
  const labelled = change
    .split(" → ")
    .map((s) => labelFor("status", s))
    .join(" → ");
  return [labelled, ...reason].join(": ");
}

export type NewLeadInput = {
  fullName: string;
  phone: string;
  intent: "buy" | "rent";
  bhk: string;
  budgetMaxLakh: string;
  localities: string;
};

/** Validates the add-lead form. Returns an error message or the cleaned requirement (null if none given). */
export function validateNewLead(input: NewLeadInput) {
  if (!input.fullName.trim()) return { error: "Enter the lead's name." };
  const phone = input.phone.trim();
  if (phone && (normalizeIndianPhone(phone)?.replace(/\D/g, "").length ?? 0) < 10) {
    return { error: "That phone number looks too short." };
  }
  const bhk = input.bhk.trim() ? Number.parseInt(input.bhk, 10) : null;
  if (bhk !== null && (!Number.isFinite(bhk) || bhk < 0 || bhk > 20)) return { error: "BHK should be a number like 2 or 3." };
  const lakh = input.budgetMaxLakh.trim() ? Number.parseFloat(input.budgetMaxLakh) : null;
  if (lakh !== null && (!Number.isFinite(lakh) || lakh <= 0)) return { error: "Budget should be in lakh, like 85 or 120." };
  const localities = input.localities
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const hasRequirement = bhk !== null || lakh !== null || localities.length > 0;
  return {
    requirement: hasRequirement
      ? {
          intent: input.intent,
          bhk_min: bhk,
          bhk_max: bhk,
          budget_min: null,
          budget_max: lakh === null ? null : Math.round(lakh * 100000),
          localities
        }
      : null
  };
}

// ---------------------------------------------------------------------------
// Device features (photos, location, contacts)
// ---------------------------------------------------------------------------

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Decodes base64 (from the image picker) to bytes for Supabase Storage. No atob needed. */
export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let i = 0;
  for (const ch of clean) {
    buffer = (buffer << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[i++] = (buffer >> bits) & 0xff;
    }
  }
  return out.subarray(0, i);
}

/** "<org>/<property>/<file>.jpg" from a property-media public URL, for deleting the file. */
export function storagePathFromPublicUrl(url: string, bucket = "property-media"): string | null {
  const marker = `/storage/v1/object/public/${bucket}/`;
  const at = url.indexOf(marker);
  return at === -1 ? null : decodeURIComponent(url.slice(at + marker.length).split("?")[0]);
}

/** Google Maps link for a saved listing location (opens the Maps app on phones). */
export function mapsUrl(latitude: number, longitude: number) {
  return `https://www.google.com/maps/search/?api=1&query=${latitude.toFixed(6)},${longitude.toFixed(6)}`;
}

/** The number to use from a contact: prefer an Indian mobile, then anything labelled mobile, then the first. */
export function pickContactPhone(phones: { number?: string | null; label?: string | null }[]): string | null {
  const numbers = phones.filter((p) => p.number?.trim());
  // Strip only the country code: "080 2222 3333" is a Bengaluru landline, not a mobile.
  const digits = (n: string) => n.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  const indianMobile = numbers.find((p) => /^[6-9]\d{9}$/.test(digits(p.number!)));
  const labelled = numbers.find((p) => /mobile|cell/i.test(p.label ?? ""));
  return (indianMobile ?? labelled ?? numbers[0])?.number?.trim() ?? null;
}

export type ScoreBand = "all" | "hot" | "warm" | "cold";
export type LeadFilter = { status: string; source: string | null; sort: "follow_up" | "score" | "newest"; band: ScoreBand };
export const DEFAULT_LEAD_FILTER: LeadFilter = { status: "open", source: null, sort: "follow_up", band: "all" };

/** How many choices in the filter sheet differ from the usual list. Hot / Warm / Cold sits outside the sheet. */
export const filterCount = (f: LeadFilter) => Number(f.status !== "open") + Number(!!f.source) + Number(f.sort !== "follow_up");

/** Lowest score in a band and the first one above it; the same limits as scoreBand(). */
export const SCORE_RANGE: Record<Exclude<ScoreBand, "all">, [number, number]> = { hot: [70, 101], warm: [40, 70], cold: [0, 40] };
