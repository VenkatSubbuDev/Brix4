import Link from "next/link";
import { RentalForm } from "@/components/rentals/rental-form";
import { getLeadOptions } from "@/lib/deals/queries";
import { getPropertyOptions } from "@/lib/leads/queries";
import { createRental } from "@/lib/rentals/actions";
import { getSession } from "@/lib/session";

export default async function NewRentalPage({ searchParams }: { searchParams: Promise<{ property?: string }> }) {
  const { property } = await searchParams;
  const session = await getSession();
  const [properties, leads] = await Promise.all([getPropertyOptions(session.org.orgId), getLeadOptions(session.org.orgId)]);
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/dashboard/rentals" className="text-sm font-medium text-[color:var(--brand)]">
        ← Rentals
      </Link>
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Add a rental</h1>
      <RentalForm action={createRental} properties={properties} leads={leads} defaultPropertyId={property} submitLabel="Save rental" />
    </div>
  );
}
