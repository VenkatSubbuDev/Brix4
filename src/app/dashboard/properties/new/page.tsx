import Link from "next/link";
import { PropertyForm } from "@/components/properties/property-form";
import { getOrgProfile } from "@/lib/org";
import { createProperty } from "@/lib/properties/actions";
import { getSession } from "@/lib/session";

export default async function NewPropertyPage() {
  const session = await getSession();
  const org = await getOrgProfile(session.org.orgId);
  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/dashboard/properties" className="text-sm font-medium text-[color:var(--brand)]">
        ← Properties
      </Link>
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Add property</h1>
      <PropertyForm action={createProperty} submitLabel="Save listing" defaultCity={org?.city ?? undefined} />
    </div>
  );
}
