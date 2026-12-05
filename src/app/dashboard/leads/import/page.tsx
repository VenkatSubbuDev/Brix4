import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { ImportForm } from "@/components/leads/import-form";
import { MAX_IMPORT_ROWS } from "@/lib/leads/csv";
import { getTeam } from "@/lib/leads/queries";
import { getSession } from "@/lib/session";

export default async function ImportLeadsPage() {
  const session = await getSession();
  const team = await getTeam(session.org.orgId);

  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/dashboard/leads" className="inline-flex items-center gap-1 text-sm font-medium text-[color:var(--brand)]">
        <ChevronLeft className="h-4 w-4" />
        Leads
      </Link>
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Import leads from a spreadsheet</h1>
        <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">
          Works with exports from 99acres, MagicBricks, Housing and Facebook lead forms, or your own sheet. The file needs a
          Phone (or Mobile) column. Name, Email, Source and Notes are picked up if present, and any other columns are kept in
          the notes. Numbers already in Brix4 are skipped, so it&apos;s safe to import the same file twice. Up to{" "}
          {MAX_IMPORT_ROWS.toLocaleString("en-IN")} rows at a time.
        </p>
      </div>
      <ImportForm team={team} canAssign={session.canSeeAllLeads} currentUserId={session.userId} />
    </div>
  );
}
