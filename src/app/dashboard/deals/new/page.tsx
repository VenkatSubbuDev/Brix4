import Link from "next/link";
import { DealForm } from "@/components/deals/deal-form";
import { createDeal } from "@/lib/deals/actions";
import { getLeadOptions } from "@/lib/deals/queries";
import { getPropertyOptions } from "@/lib/leads/queries";
import { getSession } from "@/lib/session";

export default async function NewDealPage({ searchParams }: { searchParams: Promise<{ lead?: string; property?: string }> }) {
  const { lead, property } = await searchParams;
  const session = await getSession();
  const [leads, properties] = await Promise.all([getLeadOptions(session.org.orgId), getPropertyOptions(session.org.orgId)]);
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/dashboard/deals" className="text-sm font-medium text-[color:var(--brand)]">
        ← Deals
      </Link>
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Record a deal</h1>
      <p className="text-sm text-[color:var(--muted-foreground)]">Saving marks the lead as Won and the listing as Token received (Sold or Rented once registered).</p>
      <DealForm action={createDeal} leads={leads} properties={properties} defaultLeadId={lead} defaultPropertyId={property} submitLabel="Save deal" />
    </div>
  );
}
