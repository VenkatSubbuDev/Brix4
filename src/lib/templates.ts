// Message templates for WhatsApp/SMS. Pure: used by server pages, client components and the Android app.

export type MessageTemplate = { id: string; name: string; body: string };

type Placeholder = "name" | "agent" | "agency" | "property" | "site" | "looking_for" | "listing" | "link";
export type TemplateValues = Partial<Record<Placeholder, string | null | undefined>>;

/** Starting templates, shown until the agency saves its own. Placeholders: {name} {agent} {agency} {property} {site}. */
export const DEFAULT_TEMPLATES: MessageTemplate[] = [
  { id: "intro", name: "First contact", body: "Hi {name}, this is {agent} from {agency}. You enquired about a property. When is a good time to talk?" },
  { id: "missed", name: "Missed call", body: "Hi {name}, I tried calling you about your property search. Please call me back on this number when free. – {agent}" },
  { id: "share", name: "Share listings", body: "Hi {name}, here are a few homes that match what you're looking for: {site}" },
  { id: "visit", name: "Visit reminder", body: "Hi {name}, reminder about our site visit. I'll share the location pin shortly. – {agent}, {agency}" },
  { id: "thanks", name: "After visit", body: "Hi {name}, thanks for visiting today. What did you think of the place? Happy to show a few more options." }
];

/**
 * Ready messages for sharing a listing with a lead. Always offered next to the agency's own templates.
 * Extra placeholders: {looking_for} ("2 BHK flat for rent in Whitefield"), {listing} (title and price), {link}.
 */
export const SHARE_TEMPLATES: MessageTemplate[] = [
  {
    id: "share-best",
    name: "Best match",
    body: "Hello {name}, looking for the best {looking_for}? I have one that fits: {listing}. Photos and details: {link} – {agent}, {agency}"
  },
  {
    id: "share-visit",
    name: "Invite to visit",
    body: "Hello {name}, {listing} is available and matches your {looking_for} search. Shall I fix a site visit this week? {link} – {agent}"
  },
  {
    id: "share-still",
    name: "Still looking?",
    body: "Hello {name}, are you still looking for a {looking_for}? I have a few good options, including {listing}. {link} – {agent}, {agency}"
  }
];

/** Fill the placeholders in a template. Unknown or empty placeholders are dropped and the gaps tidied. */
export function fillTemplate(body: string, values: TemplateValues) {
  return body
    .replace(/\{(name|agent|agency|property|site|looking_for|listing|link)\}/g, (_, key: Placeholder) => values[key] ?? "")
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/:\s*(?=–|$)/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

type RequirementLike = {
  intent: "buy" | "rent";
  property_types?: string[] | null;
  bhk_min?: number | null;
  bhk_max?: number | null;
  localities?: string[] | null;
};

const TYPE_WORDS: Record<string, string> = {
  apartment: "flat",
  villa: "villa",
  independent_house: "house",
  plot: "plot",
  commercial_office: "office",
  commercial_shop: "shop"
};

/** "2 BHK flat for rent in Whitefield" from a lead's requirement (or "home to buy" when there is none). */
export function lookingFor(r: RequirementLike | null | undefined) {
  if (!r) return "home";
  const bhk = r.bhk_min ? (r.bhk_max && r.bhk_max !== r.bhk_min ? `${r.bhk_min}–${r.bhk_max} BHK` : `${r.bhk_min} BHK`) : "";
  const types = (r.property_types ?? []).map((t) => TYPE_WORDS[t]).filter(Boolean);
  const what = types.length === 1 ? types[0] : r.intent === "rent" ? "home" : "property";
  const where = (r.localities ?? []).filter(Boolean).slice(0, 2).join(" or ");
  return [bhk, what, r.intent === "rent" ? "for rent" : "to buy", where ? `in ${where}` : ""].filter(Boolean).join(" ");
}

type ListingLike = { title: string; price: number; listing_kind: "sale" | "rent"; locality?: string | null };

/** "Prestige Lakeside 2 BHK, ₹38,000/month in Whitefield" for {listing}. formatPrice is passed in to keep this file import-free. */
export function describeListing(p: ListingLike, formatPrice: (n: number) => string) {
  return `${p.title}, ${formatPrice(p.price)}${p.listing_kind === "rent" ? "/month" : ""}${p.locality && !p.title.includes(p.locality) ? ` in ${p.locality}` : ""}`;
}
