import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PortalFooter } from "@/components/portal/portal-footer";
import { PropertyForm } from "@/components/properties/property-form";
import { getOwnerAccount } from "@/lib/owner";
import { createOwnerListing } from "@/lib/owner-actions";

export const metadata: Metadata = { title: "Add a property | Brix4", robots: { index: false } };

export default async function NewOwnerListingPage() {
  const account = await getOwnerAccount();
  if (!account) redirect("/account/login?next=/my-listings/new");
  if (!account.org) redirect("/my-listings");
  return (
    <main>
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/my-listings" className="text-sm font-medium text-[color:var(--brand)]">
          ← My listings
        </Link>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Add a property</h1>
        <p className="text-sm text-[color:var(--muted-foreground)]">You can add photos after saving.</p>
        <PropertyForm action={createOwnerListing} submitLabel="Save listing" variant="owner" />
      </div>
      <PortalFooter />
    </main>
  );
}
