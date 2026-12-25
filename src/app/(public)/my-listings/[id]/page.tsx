import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { FeaturePanel } from "@/components/billing/feature-panel";
import { PortalFooter } from "@/components/portal/portal-footer";
import { AvailabilityButtons } from "@/components/properties/availability-buttons";
import { ListingPhotos } from "@/components/properties/listing-photos";
import { PropertyForm } from "@/components/properties/property-form";
import { getCatalog } from "@/lib/billing/queries";
import { paymentsConfigured } from "@/lib/billing/razorpay";
import { getOwnerAccount } from "@/lib/owner";
import { deleteOwnerListing, setOwnerAvailability, updateOwnerListing } from "@/lib/owner-actions";
import { availabilityState } from "@/lib/properties/availability";
import { getProperty } from "@/lib/properties/queries";

export const metadata: Metadata = { title: "Edit listing | Brix4", robots: { index: false } };

export default async function OwnerListingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ added?: string }> }) {
  const [{ id }, { added }] = await Promise.all([params, searchParams]);
  const account = await getOwnerAccount();
  if (!account) redirect(`/account/login?next=/my-listings/${id}`);
  if (!account.org) redirect("/my-listings");
  const [result, catalog] = await Promise.all([getProperty(account.org.id, id), getCatalog()]);
  if (!result) redirect("/my-listings");
  const p = result.property;
  const live = p.is_public && p.status === "available";

  return (
    <main>
      <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/my-listings" className="text-sm font-medium text-[color:var(--brand)]">
          ← My listings
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{p.title}</h1>
          {live ? (
            <Link href={`/property/${p.id}`} className="btn-secondary text-sm">
              View on brix4.com <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>
        {added ? <p className="text-sm text-emerald-700 dark:text-emerald-300">Listing saved. Add photos so buyers notice it.</p> : null}
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <PropertyForm key={`${p.status}${p.is_public}${p.available_from}`} action={updateOwnerListing.bind(null, p.id)} property={p} submitLabel="Save changes" variant="owner" />
          <aside className="space-y-4">
            <section className="surface-panel space-y-2">
              <h2 className="text-sm font-semibold">{availabilityState(p).label}</h2>
              <AvailabilityButtons id={p.id} listing={p} action={setOwnerAvailability} />
            </section>
            <ListingPhotos orgId={account.org.id} propertyId={p.id} photos={p.media_urls ?? []} latitude={p.latitude} longitude={p.longitude} />
            <FeaturePanel
              propertyId={p.id}
              live={live}
              featuredUntil={p.featured_until}
              credits={0}
              product={catalog.products.find((x) => x.kind === "featured" && x.active)}
              paymentsOn={paymentsConfigured()}
              ownerOrgId={account.org.id}
            />
            <form action={deleteOwnerListing.bind(null, p.id)}>
              <button type="submit" className="text-sm text-rose-600 hover:underline dark:text-rose-300">
                Delete this listing
              </button>
            </form>
          </aside>
        </div>
      </div>
      <PortalFooter />
    </main>
  );
}
