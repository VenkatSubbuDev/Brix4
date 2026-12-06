import type { Metadata } from "next";
import Link from "next/link";
import { ROLE_LABELS } from "@/lib/leads/constants";
import { createClient } from "@/lib/supabase/server";
import { AcceptInviteForm } from "./accept-form";

export const metadata: Metadata = { title: "Join your team · Brix4", robots: { index: false } };

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  const [{ data: rows }, { data: claims }] = await Promise.all([
    supabase.rpc("get_invite", { p_token: token }),
    supabase.auth.getClaims()
  ]);
  const invite = (rows as { org_name: string; role: string; email: string; accepted: boolean }[] | null)?.[0];
  const email = (claims?.claims?.email as string | undefined)?.toLowerCase() ?? null;
  const next = encodeURIComponent(`/join/${token}`);

  return (
    <main className="mx-auto w-full max-w-md px-4 py-16">
      <section className="surface-panel space-y-4 text-center">
        {!invite ? (
          <>
            <h1 className="font-heading text-2xl font-semibold">This invite link isn&apos;t valid</h1>
            <p className="text-sm text-[color:var(--muted-foreground)]">Ask the person who invited you to send a new link.</p>
          </>
        ) : (
          <>
            <h1 className="font-heading text-2xl font-semibold">Join {invite.org_name}</h1>
            <p className="text-sm text-[color:var(--muted-foreground)]">
              You&apos;re invited as <strong>{ROLE_LABELS[invite.role] ?? invite.role}</strong> on Brix4, with {invite.email}.
            </p>
            {invite.accepted && email !== invite.email ? (
              <p className="text-sm">This invite has already been used.</p>
            ) : email === invite.email ? (
              <AcceptInviteForm token={token} />
            ) : email ? (
              <p className="text-sm text-rose-600 dark:text-rose-300">
                You&apos;re logged in as {email}. Log out and log in with {invite.email} to join.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                <Link href={`/register?email=${encodeURIComponent(invite.email)}`} className="btn-primary justify-center">
                  Create my account
                </Link>
                <Link href={`/login?next=${next}`} className="btn-secondary justify-center">
                  I already have an account
                </Link>
                <p className="text-xs text-[color:var(--muted-foreground)]">Use {invite.email} so you join the right agency.</p>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
