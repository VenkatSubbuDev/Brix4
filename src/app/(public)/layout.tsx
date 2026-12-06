import { headers } from "next/headers";
import { Analytics } from "@/components/analytics";
import { SiteHeader } from "@/components/site-header";
import { isAgentHost } from "@/lib/site";

// Brix4's own public pages: the portal (brix4.com), the broker landing page and sign-in (agent.brix4.com).
// Agency sites (/b/[slug]) and the dashboard have their own headers.
export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const onAgentHost = isAgentHost((await headers()).get("host"));
  return (
    <>
      <SiteHeader onAgentHost={onAgentHost} />
      {children}
      <Analytics />
    </>
  );
}
