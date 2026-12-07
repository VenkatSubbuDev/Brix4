import type { Metadata } from "next";
import Link from "next/link";
import { PortalFooter } from "@/components/portal/portal-footer";
import { SavedLists } from "@/components/portal/saved-lists";

export const metadata: Metadata = { title: "Your saved homes | Brix4", robots: { index: false } };

export default function SavedPage() {
  return (
    <main>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">Saved</h1>
          <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">
            Kept on this phone or computer.{" "}
            <Link href="/account/login?next=/saved" className="font-medium text-[color:var(--brand)]">
              Sign in
            </Link>{" "}
            to keep them on every device and get an email when new homes match.
          </p>
        </div>
        <SavedLists />
      </div>
      <PortalFooter />
    </main>
  );
}
