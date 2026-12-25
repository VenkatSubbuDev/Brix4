import type { Metadata } from "next";
import { CompareTable } from "@/components/portal/compare-table";
import { PortalFooter } from "@/components/portal/portal-footer";
import { SignInGate } from "@/components/portal/sign-in-gate";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Compare homes | Brix4", robots: { index: false } };

export default async function ComparePage() {
  const viewer = await getViewer();
  return (
    <main>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">Compare homes</h1>
        {viewer ? (
          <CompareTable />
        ) : (
          <div className="max-w-md">
            <SignInGate next="/compare" title="Sign in to compare homes" text="Your picks are kept in this browser and show up here after you sign in." />
          </div>
        )}
      </div>
      <PortalFooter />
    </main>
  );
}
