import Link from "next/link";
import { notFound } from "next/navigation";
import { RentalForm } from "@/components/rentals/rental-form";
import { getLeadOptions } from "@/lib/deals/queries";
import { formatDate } from "@/lib/format";
import { getPropertyOptions } from "@/lib/leads/queries";
import { deleteRental, renewRental, updateRental } from "@/lib/rentals/actions";
import { daysUntil, getRental } from "@/lib/rentals/queries";
import { getSession } from "@/lib/session";

export default async function RentalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const [rental, properties, leads] = await Promise.all([getRental(session.org.orgId, id), getPropertyOptions(session.org.orgId), getLeadOptions(session.org.orgId)]);
  if (!rental) notFound();
  const days = daysUntil(rental.end_date);

  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/dashboard/rentals" className="text-sm font-medium text-[color:var(--brand)]">
        ← Rentals
      </Link>
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{rental.tenant_name}</h1>
        <p className="text-sm text-[color:var(--muted-foreground)]">
          {rental.properties?.title ?? "Property not in Brix4"} · {formatDate(rental.start_date)} to {formatDate(rental.end_date)}
          {rental.status === "active" ? (days < 0 ? " · ended" : ` · ${days} days left`) : ` · ${rental.status}`}
        </p>
      </div>

      {rental.status === "active" ? (
        <form action={renewRental.bind(null, rental.id)} className="surface-panel flex flex-wrap items-end gap-3 text-sm">
          <div className="w-full">
            <h2 className="font-semibold">Renew the agreement</h2>
            <p className="text-xs text-[color:var(--muted-foreground)]">Starts a new agreement the day after this one ends, with the same terms.</p>
          </div>
          <label className="space-y-1.5">
            <span className="block font-medium">Months</span>
            <input name="months" type="number" min={1} max={60} defaultValue={11} className="input-field w-24" />
          </label>
          <label className="space-y-1.5">
            <span className="block font-medium">Rent increase %</span>
            <input name="hike" type="number" min={0} max={100} step="0.5" defaultValue={5} className="input-field w-28" />
          </label>
          <button type="submit" className="btn-secondary">
            Renew
          </button>
        </form>
      ) : null}

      <RentalForm action={updateRental.bind(null, rental.id)} rental={rental} properties={properties} leads={leads} submitLabel="Save changes" />
      {session.canSeeAllLeads ? (
        <form action={deleteRental.bind(null, rental.id)}>
          <button type="submit" className="text-sm text-rose-600 hover:underline dark:text-rose-300">
            Delete this rental
          </button>
        </form>
      ) : null}
    </div>
  );
}
