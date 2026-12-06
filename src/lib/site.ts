// Agent sites live on subdomains: ravi.brix4.com. Locally: ravi.localhost:3000 (browsers resolve *.localhost).
// NEXT_PUBLIC_ROOT_DOMAIN is the bare domain, with a port for local dev.
export const ROOT_DOMAIN = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "localhost:3000").toLowerCase();

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const RESERVED_SLUGS = [
  "www", "app", "api", "admin", "dashboard", "mail", "static", "assets", "help", "support", "blog", "brix4",
  "agent", "agents", "portal", "login", "partners"
];

// brix4.com is the property portal for buyers and tenants; agent.brix4.com is the broker app.
export const AGENT_SUBDOMAIN = "agent";

const isLocalRoot = (root: string) => root.startsWith("localhost") || root.includes(".localhost");
const protocol = (root: string) => (isLocalRoot(root) ? "http" : "https");

/** True for brix4.com and www.brix4.com. */
export function isPortalHost(host: string | null | undefined, rootDomain = ROOT_DOMAIN) {
  const h = host?.toLowerCase().trim();
  return h === rootDomain || h === `www.${rootDomain}`;
}

/** True for agent.brix4.com. */
export function isAgentHost(host: string | null | undefined, rootDomain = ROOT_DOMAIN) {
  return host?.toLowerCase().trim() === `${AGENT_SUBDOMAIN}.${rootDomain}`;
}

/** A page of the broker app: appUrl("/register") -> https://agent.brix4.com/register */
export function appUrl(path = "/", rootDomain = ROOT_DOMAIN) {
  return `${protocol(rootDomain)}://${AGENT_SUBDOMAIN}.${rootDomain}${path}`;
}

/** A page of the portal: portalUrl("/explore") -> https://brix4.com/explore */
export function portalUrl(path = "/", rootDomain = ROOT_DOMAIN) {
  return `${protocol(rootDomain)}://${rootDomain}${path}`;
}

/** "ravi" for host "ravi.brix4.com" (or "ravi.localhost:3000"); null for the main site or unrelated hosts. */
export function slugFromHost(host: string | null | undefined, rootDomain = ROOT_DOMAIN): string | null {
  if (!host) return null;
  const h = host.toLowerCase().trim();
  const root = rootDomain.toLowerCase();
  if (h === root || !h.endsWith(`.${root}`)) return null;
  const sub = h.slice(0, -(root.length + 1));
  if (sub.includes(".") || !SLUG_PATTERN.test(sub) || RESERVED_SLUGS.includes(sub)) return null;
  return sub;
}

/** Public URL of an agent site. */
export function agentSiteUrl(slug: string, rootDomain = ROOT_DOMAIN) {
  return `${protocol(rootDomain)}://${slug}.${rootDomain}`;
}

/** Lowercase, hyphenated slug from a name: "Ravi Kumar Realty" -> "ravi-kumar-realty". */
export function toSlug(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}
