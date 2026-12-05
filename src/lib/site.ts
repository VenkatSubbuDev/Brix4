// Agent sites live on subdomains: ravi.brix4.com. Locally: ravi.localhost:3000 (browsers resolve *.localhost).
// NEXT_PUBLIC_ROOT_DOMAIN is the bare domain, with a port for local dev.
export const ROOT_DOMAIN = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || "localhost:3000").toLowerCase();

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const RESERVED_SLUGS = ["www", "app", "api", "admin", "dashboard", "mail", "static", "assets", "help", "support", "blog", "brix4"];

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
  const local = rootDomain.startsWith("localhost") || rootDomain.includes(".localhost");
  return `${local ? "http" : "https"}://${slug}.${rootDomain}`;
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
