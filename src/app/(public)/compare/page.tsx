import type { Metadata } from "next";
import { CompareTable } from "@/components/portal/compare-table";
import { PortalFooter } from "@/components/portal/portal-footer";

export const metadata: Metadata = { title: "Compare homes | Brix4", robots: { index: false } };

export default function ComparePage() {
  return (
    <main>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">Compare homes</h1>
        <CompareTable />
      </div>
      <PortalFooter />
    </main>
  );
}
