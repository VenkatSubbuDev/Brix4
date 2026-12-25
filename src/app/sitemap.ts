import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { getSitemapRows, placeSlug } from "@/lib/portal";
import { appUrl, isAgentHost, isPortalHost, portalUrl } from "@/lib/site";

// brix4.com: listings, city and locality pages and agency profiles. agent.brix4.com: the broker landing page.
// Other hosts get an empty sitemap.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const host = (await headers()).get("host");
  if (isAgentHost(host)) return [{ url: appUrl("/"), changeFrequency: "weekly", priority: 1 }];
  if (!isPortalHost(host)) return [];
  const rows = await getSitemapRows();
  const path = (r: (typeof rows)[number]) => {
    if (r.kind === "listing") return `/property/${r.key}`;
    if (r.kind === "city") return `/in/${placeSlug(r.key)}`;
    if (r.kind === "locality") return `/in/${placeSlug(r.key)}/${placeSlug(r.sub ?? "")}`;
    if (r.kind === "project") return `/project/${r.key}`;
    return `/agency/${r.key}`;
  };
  const seen = new Set<string>();
  return [
    { url: portalUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: portalUrl("/explore"), changeFrequency: "hourly", priority: 0.9 },
    { url: portalUrl("/projects"), changeFrequency: "daily", priority: 0.8 },
    { url: portalUrl("/explore?kind=sale"), changeFrequency: "hourly", priority: 0.8 },
    { url: portalUrl("/explore?kind=rent"), changeFrequency: "hourly", priority: 0.8 },
    { url: portalUrl("/explore?by=owner"), changeFrequency: "daily", priority: 0.7 },
    { url: portalUrl("/post-property"), changeFrequency: "monthly", priority: 0.6 },
    { url: portalUrl("/estimate"), changeFrequency: "monthly", priority: 0.6 },
    // Cities typed with different capitals map to one page.
    ...rows.filter((r) => !seen.has(path(r)) && !!seen.add(path(r))).map((r) => ({
      url: portalUrl(path(r)),
      lastModified: r.updated_at,
      changeFrequency: r.kind === "listing" ? ("weekly" as const) : ("daily" as const),
      priority: r.kind === "listing" ? 0.6 : 0.8
    }))
  ];
}
