// Message templates for WhatsApp/SMS. Pure: used by server pages and client components.

export type MessageTemplate = { id: string; name: string; body: string };

/** Starting templates, shown until the agency saves its own. Placeholders: {name} {agent} {agency} {property}. */
export const DEFAULT_TEMPLATES: MessageTemplate[] = [
  { id: "intro", name: "First contact", body: "Hi {name}, this is {agent} from {agency}. You enquired about a property. When is a good time to talk?" },
  { id: "missed", name: "Missed call", body: "Hi {name}, I tried calling you about your property search. Please call me back on this number when free. – {agent}" },
  { id: "share", name: "Share listings", body: "Hi {name}, here are a few homes that match what you're looking for: {site}" },
  { id: "visit", name: "Visit reminder", body: "Hi {name}, reminder about our site visit. I'll share the location pin shortly. – {agent}, {agency}" },
  { id: "thanks", name: "After visit", body: "Hi {name}, thanks for visiting today. What did you think of the place? Happy to show a few more options." }
];

/** Fill {name} {agent} {agency} {property} {site} in a template. Unknown placeholders are dropped. */
export function fillTemplate(body: string, values: Partial<Record<"name" | "agent" | "agency" | "property" | "site", string | null | undefined>>) {
  return body
    .replace(/\{(name|agent|agency|property|site)\}/g, (_, key: keyof typeof values) => values[key] ?? "")
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}
