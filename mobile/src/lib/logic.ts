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
