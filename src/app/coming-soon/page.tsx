import type { Metadata } from "next";
import { BrandMark } from "@/components/brand-mark";
import { appUrl, portalUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Brix4 · Coming soon",
  description: "India's property portal and CRM for brokers. Launching very soon.",
  robots: { index: false, follow: false }
};

// Shown on every public page until Brix4 is launched (src/lib/launch.ts).
export default function ComingSoonPage() {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center px-6 py-16 text-center">
      <div className="flex items-center gap-2.5">
        <BrandMark />
        <span className="font-heading text-2xl font-semibold">Brix4</span>
      </div>
      <h1 className="mt-10 max-w-xl font-heading text-4xl font-semibold tracking-tight sm:text-5xl">Something new is about to be born.</h1>
      <p className="mt-4 max-w-md text-[color:var(--muted-foreground)]">
        Find homes and talk straight to the agent. A CRM for brokers who work on WhatsApp. Brix4 opens its doors very soon.
      </p>
      <footer className="mt-16 flex gap-5 text-sm text-[color:var(--muted-foreground)]">
        <a href={portalUrl("/privacy")} className="hover:text-[color:var(--foreground)]">Privacy</a>
        <a href={portalUrl("/terms")} className="hover:text-[color:var(--foreground)]">Terms</a>
        <a href={appUrl("/login")} className="hover:text-[color:var(--foreground)]">Team sign in</a>
      </footer>
    </main>
  );
}
