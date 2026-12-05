import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { LeadForm } from "@/components/leads/lead-form";
import { createLead } from "@/lib/leads/actions";
import { getPropertyOptions, getTeam } from "@/lib/leads/queries";
import { getSession } from "@/lib/session";

export default async function NewLeadPage() {
  const session = await getSession();
  const [team, properties] = await Promise.all([getTeam(session.org.orgId), getPropertyOptions(session.org.orgId)]);

  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/dashboard/leads" className="inline-flex items-center gap-1 text-sm font-medium text-[color:var(--brand)]">
        <ChevronLeft className="h-4 w-4" />
        Leads
      </Link>
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Add lead</h1>
      <LeadForm
        action={createLead}
        team={team}
        properties={properties}
        currentUserId={session.userId}
        canAssign={session.canSeeAllLeads}
        submitLabel="Save lead"
      />
    </div>
  );
}
