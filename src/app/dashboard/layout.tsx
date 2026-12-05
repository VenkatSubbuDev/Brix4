import type { ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { getSession } from "@/lib/session";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  // proxy.ts already redirects signed-out visitors; getSession() checks again and loads the agency.
  const session = await getSession();

  return (
    <DashboardShell
      user={{
        name: session.fullName || session.email || "You",
        orgId: session.org.orgId,
        orgName: session.org.orgName,
        role: session.org.role,
        memberships: session.memberships
      }}
    >
      {children}
    </DashboardShell>
  );
}
