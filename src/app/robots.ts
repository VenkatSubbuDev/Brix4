import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { appUrl, isAgentHost, isPortalHost, portalUrl, slugFromHost } from "@/lib/site";

// Served on every host (the proxy skips .txt). brix4.com and agent.brix4.com each list their own sitemap;
// agency sites (ravi.brix4.com) are crawlable; any other address (brix4.vercel.app, previews) is kept out of search.
export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = (await headers()).get("host");
  const known = isPortalHost(host) || isAgentHost(host) || !!slugFromHost(host);
  // The QA site (qa.brix4.com, test database) is never indexed.
  if (!known || process.env.NEXT_PUBLIC_APP_ENV === "qa") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/api", "/auth", "/saved", "/compare", "/account", "/my-listings", "/join"] },
    sitemap: isPortalHost(host) ? portalUrl("/sitemap.xml") : isAgentHost(host) ? appUrl("/sitemap.xml") : undefined
  };
}
