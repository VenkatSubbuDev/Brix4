import type { ReactNode } from "react";
import { after } from "next/server";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { recordWebActivity } from "@/lib/activity";
import { unreadCount } from "@/lib/notifications";
import { getSession } from "@/lib/session";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  // proxy.ts already redirects signed-out visitors; getSession() checks again and loads the agency.
  const [session, unread] = await Promise.all([getSession(), unreadCount().catch(() => 0)]);
  // Last-active is written after the response is sent, so it never slows the page down.
  after(await recordWebActivity());
  const suspended = session.org.subscriptionStatus === "suspended" && !session.isPlatformAdmin;

  return (
    <DashboardShell
      user={{
        name: session.fullName || session.email || "You",
        avatarUrl: session.avatarUrl,
        orgId: session.org.orgId,
        orgName: session.org.orgName,
        role: session.org.role,
        memberships: session.memberships,
        isPlatformAdmin: session.isPlatformAdmin
      }}
      unread={unread}
    >
      {suspended ? (
        <section className="surface-panel mx-auto max-w-lg text-center">
          <h1 className="font-heading text-xl font-semibold">This agency&apos;s account is paused</h1>
          <p className="mt-2 text-sm text-[color:var(--muted-foreground)]">
            Your leads and listings are safe. Contact Brix4 support to turn the account back on.
          </p>
        </section>
      ) : (
        children
      )}
    </DashboardShell>
  );
}
