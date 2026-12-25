// Indian formatting helpers. Safe to use on server and client.

const IST = "Asia/Kolkata";
const IST_OFFSET_MS = 330 * 60 * 1000; // +05:30, no daylight saving

/**
 * Normalise an Indian phone number to +91XXXXXXXXXX. Mirrors public.normalize_in_phone in the database,
 * which is the source of truth for duplicate detection.
 */
export function normalizeIndianPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("00")) digits = digits.slice(2);

  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  if (raw.trim().startsWith("+") || raw.replace(/\s/g, "").startsWith("00")) return `+${digits}`;
  return digits;
}

/** A contact number for a person: normalised, or null when it has fewer than 10 digits (same rule as the database). */
export function contactPhone(raw: string | null | undefined): string | null {
  return (raw ?? "").replace(/\D/g, "").length >= 10 ? normalizeIndianPhone(raw) : null;
}

/** "+919845012345" -> "+91 98450 12345". Other formats are returned unchanged. */
export function formatPhone(phone: string | null | undefined) {
  const n = normalizeIndianPhone(phone);
  if (!n) return "";
  const m = /^\+91(\d{5})(\d{5})$/.exec(n);
  return m ? `+91 ${m[1]} ${m[2]}` : (phone ?? "");
}

/** Digits for tel: and wa.me links, e.g. "919845012345". */
export function phoneDigits(phone: string | null | undefined) {
  return normalizeIndianPhone(phone)?.replace(/\D/g, "") ?? "";
}

export function whatsappUrl(phone: string | null | undefined, text?: string) {
  const digits = phoneDigits(phone);
  if (!digits) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

/** ₹ in lakh / crore: 8800000 -> "₹88 L", 23500000 -> "₹2.35 Cr", 45000 -> "₹45K". */
export function formatINR(amount: number | string | null | undefined) {
  if (amount === null || amount === undefined || amount === "") return "—";
  const n = Number(amount);
  if (!Number.isFinite(n)) return "—";
  const trim = (x: number) => String(Number(x.toFixed(2)));
  if (n >= 1e7) return `₹${trim(n / 1e7)} Cr`;
  if (n >= 1e5) return `₹${trim(n / 1e5)} L`;
  if (n >= 1e3) return `₹${trim(n / 1e3)}K`;
  return `₹${n}`;
}

export function formatBudget(min: number | string | null | undefined, max: number | string | null | undefined) {
  if (min && max) return `${formatINR(min)}–${formatINR(max).replace("₹", "")}`;
  if (max) return `up to ${formatINR(max)}`;
  if (min) return `from ${formatINR(min)}`;
  return "";
}

/** "29 Nov 2026" */
export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", { timeZone: IST, day: "2-digit", month: "short", year: "numeric" });
}

/** "29 Nov 2026, 11:30 am" */
export function formatDateTime(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN", {
    timeZone: IST,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

/** "11:30 am" */
export function formatTime(value: string | Date) {
  return new Date(value).toLocaleTimeString("en-IN", { timeZone: IST, hour: "numeric", minute: "2-digit" });
}

/** Start of the IST day containing `date`, offset by `addDays`, as a UTC Date. */
export function startOfIstDay(date = new Date(), addDays = 0) {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const startUtc = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + addDays) - IST_OFFSET_MS;
  return new Date(startUtc);
}

/** Value for <input type="datetime-local"> showing an instant in IST. */
export function toIstInputValue(value: string | Date | null | undefined) {
  if (!value) return "";
  const ist = new Date(new Date(value).getTime() + IST_OFFSET_MS);
  return ist.toISOString().slice(0, 16);
}

/** Parse <input type="datetime-local"> ("2026-12-01T11:00"), read as IST, into an ISO string. */
export function fromIstInputValue(value: string | null | undefined) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(`${value}:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Quick follow-up choices: same time-of-day as now (rounded to the hour, 10 am–7 pm) on a later IST day. */
export function followUpPreset(days: number, now = new Date()) {
  const day = startOfIstDay(now, days);
  const istHour = new Date(now.getTime() + IST_OFFSET_MS).getUTCHours();
  const hour = Math.min(Math.max(istHour + 1, 10), 19);
  return new Date(day.getTime() + hour * 3600 * 1000);
}

/**
 * Read an amount the way brokers type it: "85 L", "85 lakh", "1.2 Cr", "45,000", "45k" -> rupees.
 * Returns null when it isn't a positive amount.
 */
export function parseIndianAmount(raw: string | null | undefined) {
  if (!raw) return null;
  const m = raw.toLowerCase().replace(/[₹,\s]/g, "").replace(/^rs\.?/, "").match(/^(\d+(?:\.\d+)?)(cr|crore|crores|l|lac|lakh|lakhs|k|thousand)?$/);
  if (!m) return null;
  const n = Number.parseFloat(m[1]);
  const unit = m[2] ?? "";
  const mult = unit.startsWith("c") ? 1e7 : unit.startsWith("l") ? 1e5 : unit.startsWith("k") || unit === "thousand" ? 1e3 : 1;
  const value = Math.round(n * mult);
  return value > 0 ? value : null;
}

/** Monthly EMI for a loan: amount, yearly rate in %, years. */
export function emi(principal: number, ratePct: number, years: number) {
  const n = Math.round(years * 12);
  if (principal <= 0 || n <= 0) return 0;
  const r = ratePct / 1200;
  if (r === 0) return principal / n;
  const f = Math.pow(1 + r, n);
  return (principal * r * f) / (f - 1);
}
