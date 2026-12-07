import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Home } from "lucide-react";
import { PortalFooter } from "@/components/portal/portal-footer";
import { getCatalog } from "@/lib/billing/queries";
import { appUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Post your property for free | Brix4",
  description: "Owners list a flat, house or plot on Brix4 for free. Agents and agencies post with the Brix4 CRM."
};

export default async function PostPropertyPage() {
  const free = (await getCatalog()).limits.find((l) => l.plan === "pilot")?.public_listings;
  return (
    <main>
      <div className="mx-auto w-full max-w-4xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        <div className="text-center">
          <h1 className="font-heading text-3xl font-semibold tracking-tight">Post your property on Brix4</h1>
          <p className="mt-2 text-[color:var(--muted-foreground)]">Free for owners. Buyers and tenants contact you directly.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Link href="/my-listings/new" className="surface-panel group space-y-3 transition hover:border-[color:var(--brand)]">
            <Home className="h-7 w-7 text-[color:var(--brand)]" />
            <h2 className="font-heading text-xl font-semibold">I&apos;m the owner</h2>
            <ul className="space-y-1 text-sm text-[color:var(--muted-foreground)]">
              <li>Up to 3 live listings, free</li>
              <li>Your listing is marked “Owner”</li>
              <li>Your number is shown only to signed-in buyers</li>
              <li>Enquiries come to your email</li>
            </ul>
            <span className="btn-primary inline-flex">Post as owner</span>
          </Link>
          <a href={appUrl("/register")} className="surface-panel group space-y-3 transition hover:border-[color:var(--brand)]">
            <Building2 className="h-7 w-7 text-[color:var(--brand)]" />
            <h2 className="font-heading text-xl font-semibold">I&apos;m an agent or builder</h2>
            <ul className="space-y-1 text-sm text-[color:var(--muted-foreground)]">
              <li>Brix4 CRM for leads, site visits and your team</li>
              <li>Your own agency website</li>
              <li>{free == null ? "Free to start" : `${free} live listings free`}; more with a paid plan</li>
              <li>Featured listings to show first in search</li>
            </ul>
            <span className="btn-secondary inline-flex">Post as agent</span>
          </a>
        </div>
      </div>
      <PortalFooter />
    </main>
  );
}
