// Buyer/tenant requirement <-> listing matching. Pure, so it is unit tested and shared by both directions.

export type MatchableProperty = {
  listing_kind: "sale" | "rent";
  property_type: string;
  price: number;
  bedrooms: number | null;
  locality: string | null;
  city: string;
};

export type MatchableRequirement = {
  intent: "buy" | "rent";
  property_types: string[];
  bhk_min: number | null;
  bhk_max: number | null;
  budget_min: number | null;
  budget_max: number | null;
  localities: string[];
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** True when the listing fits the requirement. Budget allows 10% stretch above the max. */
export function matchesRequirement(p: MatchableProperty, r: MatchableRequirement) {
  if ((r.intent === "buy") !== (p.listing_kind === "sale")) return false;
  if (r.property_types.length && !r.property_types.includes(p.property_type)) return false;
  const price = Number(p.price);
  if (r.budget_max && price > Number(r.budget_max) * 1.1) return false;
  if (r.budget_min && price < Number(r.budget_min) * 0.8) return false;
  if (p.bedrooms !== null) {
    if (r.bhk_min && p.bedrooms < r.bhk_min) return false;
    if (r.bhk_max && p.bedrooms > r.bhk_max) return false;
  }
  if (r.localities.length) {
    const place = norm(`${p.locality ?? ""} ${p.city}`);
    if (!r.localities.some((l) => norm(l) && place.includes(norm(l)))) return false;
  }
  return true;
}
