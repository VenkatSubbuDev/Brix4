import { formatBudget } from "@/lib/format";
import { labelFor } from "./constants";
import type { Requirement } from "./queries";

/** "3 BHK · Buy · ₹1.4–1.7 Cr · Whitefield, Varthur" */
export function describeRequirement(r: Requirement | null) {
  if (!r) return "";
  const bhk =
    r.bhk_min && r.bhk_max && r.bhk_min !== r.bhk_max
      ? `${r.bhk_min}–${r.bhk_max} BHK`
      : r.bhk_min || r.bhk_max
        ? `${r.bhk_min ?? r.bhk_max} BHK`
        : "";
  const types = r.property_types.filter((t) => t !== "apartment").map((t) => labelFor("propertyType", t)).join("/");
  return [bhk || types, r.intent === "rent" ? "Rent" : "Buy", formatBudget(r.budget_min, r.budget_max), r.localities.join(", ")]
    .filter(Boolean)
    .join(" · ");
}
