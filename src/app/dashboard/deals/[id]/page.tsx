import Link from "next/link";
import { notFound } from "next/navigation";
import { DealForm } from "@/components/deals/deal-form";
import { deleteDeal, updateDeal } from "@/lib/deals/actions";
import { getDeal, getLeadOptions } from "@/lib/deals/queries";
import { getPropertyOptions } from "@/lib/leads/queries";
import { getSession } from "@/lib/session";

export default async function DealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const [deal, leads, properties] = await Promise.all([getDeal(session.org.orgId, id), getLeadOptions(session.org.orgId), getPropertyOptions(session.org.orgId)]);
  if (!deal) notFound();
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/dashboard/deals" className="text-sm font-medium text-[color:var(--brand)]">
        ← Deals
      </Link>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{deal.leads?.full_name ?? "Deal"}</h1>
        {deal.leads ? (
          <Link href={`/dashboard/leads/${deal.leads.id}`} className="text-sm text-[color:var(--brand)] hover:underline">
            Open the lead
          </Link>
        ) : null}
      </div>
      <DealForm action={updateDeal.bind(null, deal.id)} deal={deal} leads={leads} properties={properties} submitLabel="Save changes" />
      {session.canSeeAllLeads ? (
        <form action={deleteDeal.bind(null, deal.id)}>
          <button type="submit" className="text-sm text-rose-600 hover:underline dark:text-rose-300">
            Delete this deal
          </button>
        </form>
      ) : null}
    </div>
  );
}
