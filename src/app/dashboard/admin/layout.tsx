import type { ReactNode } from "react";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { requirePlatformAdmin } from "@/lib/admin";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requirePlatformAdmin();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">Brix4 admin</h1>
        <p className="text-sm text-[color:var(--muted-foreground)]">Every agency, user and listing on Brix4. Only Brix4 admins see this.</p>
      </div>
      <AdminTabs />
      {children}
    </div>
  );
}
