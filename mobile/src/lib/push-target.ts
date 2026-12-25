// Which screen a tapped notification opens. No React Native imports, so it runs in tests.

export type PushTarget =
  | { mode: "agent"; name: "lead" | "chat"; id: string }
  | { mode: "agent"; name: "visits" | "rentals" | "properties" }
  | { mode: "buyer"; name: "chat"; id: string }
  | { mode: "buyer"; name: "posts" }
  | { mode: "buyer"; name: "search"; query: string }
  | { mode: "buyer"; name: "web"; link: string };

/** Whose notification it is: the CRM's, or the home seeker's (private owners included). */
export const linkSide = (link: string | null) => (link?.startsWith("https://agent.brix4.com/") ? "agent" : "buyer");

const ID = "([0-9a-f-]{36})";

/** Reads the notification's link. Anything that isn't one of Brix4's own pages gives null, and the app just opens. */
export function pushTarget(link: unknown): PushTarget | null {
  if (typeof link !== "string") return null;
  const m = link.match(/^https:\/\/(agent\.)?brix4\.com(\/[^?#]*)(\?[^#]*)?$/);
  if (!m) return null;
  const [, agent, path, query] = m;
  const id = (pattern: string) => path.match(new RegExp(`^${pattern}/${ID}$`))?.[1];
  if (agent) {
    const lead = id("/dashboard/leads");
    if (lead) return { mode: "agent", name: "lead", id: lead };
    const chat = id("/dashboard/messages");
    if (chat) return { mode: "agent", name: "chat", id: chat };
    if (path.startsWith("/dashboard/visits")) return { mode: "agent", name: "visits" };
    if (path.startsWith("/dashboard/rentals")) return { mode: "agent", name: "rentals" };
    if (path.startsWith("/dashboard/properties")) return { mode: "agent", name: "properties" };
    return null;
  }
  const chat = id("/account/messages");
  if (chat) return { mode: "buyer", name: "chat", id: chat };
  if (path === "/explore") return { mode: "buyer", name: "search", query: query ?? "" };
  // Owners read messages about their own property on the website.
  if (id("/my-listings/messages")) return { mode: "buyer", name: "web", link };
  if (path === "/my-listings") return { mode: "buyer", name: "posts" };
  return null;
}
