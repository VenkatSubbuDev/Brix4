import { Analytics } from "@/components/analytics";
import { SiteHeader } from "@/components/site-header";

// Brix4's own public pages (landing, explore, login). Agent sites (/b/[slug]) and the dashboard have their own headers.
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      {children}
      <Analytics />
    </>
  );
}
