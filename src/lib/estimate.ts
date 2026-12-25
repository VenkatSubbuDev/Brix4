// "What is my home worth?", shared by brix4.com/estimate and the app. No imports: the app bundles this file too.

export const ESTIMATE_TYPES = [
  { value: "apartment", label: "Apartment" },
  { value: "independent_house", label: "Independent house" },
  { value: "villa", label: "Villa" },
  { value: "plot", label: "Plot" }
] as const;

export type EstimateInput = { kind: "sale" | "rent"; type: string; city: string; locality: string; bhk: number | null; area: number | null };
export type Estimate = { scope: "locality" | "city"; homes: number; low: number; middle: number; high: number };

/** What's still missing, or null when the database can be asked. */
export function estimateProblem(i: EstimateInput): string | null {
  if (!i.city.trim()) return "Enter the city.";
  if (!ESTIMATE_TYPES.some((t) => t.value === i.type)) return "Pick the property type.";
  if (i.kind === "sale") return i.area && i.area >= 50 && i.area <= 200000 ? null : "Enter the area in sq ft, like 1250.";
  if (i.type === "plot") return "Plots can only be estimated for sale.";
  return i.bhk ? null : "Pick the BHK.";
}

export const estimateArgs = (i: EstimateInput) => ({
  p_kind: i.kind,
  p_city: i.city.trim(),
  p_type: i.type,
  p_locality: i.locality.trim() || null,
  p_bhk: i.kind === "rent" ? i.bhk : null,
  p_area: i.kind === "sale" ? i.area : null
});

/** One row from portal_price_estimate, or null when Brix4 has too few similar homes. */
export function toEstimate(data: unknown): Estimate | null {
  const r = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : undefined;
  if (!r) return null;
  return { scope: r.scope === "locality" ? "locality" : "city", homes: Number(r.homes), low: Number(r.low), middle: Number(r.middle), high: Number(r.high) };
}

/** Says exactly what the figure is made from. */
export function estimateBasis(e: Estimate, i: EstimateInput) {
  const type = (ESTIMATE_TYPES.find((t) => t.value === i.type)?.label ?? "home").toLowerCase();
  const what = i.kind === "rent" ? `${i.bhk}${i.bhk === 4 ? "+" : ""} BHK ${type}s for rent` : `${type}s for sale`;
  const place = i.locality.trim().replace(/(^|\s)[a-z]/g, (c) => c.toUpperCase());
  const wide = e.scope === "city" && place ? ` There are too few in ${place} alone.` : "";
  return `From ${e.homes} homes on Brix4: ${what} in ${e.scope === "locality" ? place : i.city.trim()}.${wide}`;
}

export const ESTIMATE_NOTE = "These are asking prices, not a valuation. Condition, floor, view and paperwork can change the real price.";
export const ESTIMATE_NONE = "Not enough similar homes on Brix4 in this city yet to give a fair figure. Check again as more homes are added.";
