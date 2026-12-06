import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { isPortalHost, portalUrl } from "@/lib/site";

// Served on every host (the proxy skips .txt). Only the portal gets a sitemap.
export default async function robots(): Promise<MetadataRoute.Robots> {
  const portal = isPortalHost((await headers()).get("host"));
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/api", "/auth", "/saved", "/compare"] },
    sitemap: portal ? portalUrl("/sitemap.xml") : undefined
  };
}
