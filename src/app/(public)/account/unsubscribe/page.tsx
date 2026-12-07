import type { Metadata } from "next";
import Link from "next/link";
import { PortalFooter } from "@/components/portal/portal-footer";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Email alerts | Brix4", robots: { index: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  let label: string | null = null;
  if (t && UUID.test(t)) {
    const supabase = await createClient();
    const { data } = await supabase.rpc("unsubscribe_search_alert", { p_token: t });
    label = (data as string | null) ?? null;
  }
  return (
    <main>
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="font-heading text-2xl font-semibold">{label ? "Alerts stopped" : "Link not recognised"}</h1>
        <p className="mt-2 text-sm text-[color:var(--muted-foreground)]">
          {label ? `You won't get emails for “${label}” any more. You can switch them back on in your account.` : "This link may be old. Manage your alerts in your account."}
        </p>
        <Link href="/account" className="btn-secondary mt-6 inline-flex">
          My account
        </Link>
      </div>
      <PortalFooter />
    </main>
  );
}
