"use server";

import { revalidatePath } from "next/cache";
import { PLANS, SUBSCRIPTION_STATUSES } from "@/lib/admin-constants";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export type AdminState = { ok?: boolean; error?: string };

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};

/** Change an agency's plan, status and paid-until date. The database checks admin rights again. */
export async function updateSubscription(_prev: AdminState, fd: FormData): Promise<AdminState> {
  const session = await getSession();
  if (!session.isPlatformAdmin) return { error: "Only Brix4 admins can do this." };

  const orgId = str(fd, "org_id");
  const plan = str(fd, "plan");
  const status = str(fd, "subscription_status");
  const endsAt = str(fd, "plan_ends_at");
  if (!PLANS.some((p) => p.value === plan)) return { error: "Pick a plan." };
  if (!SUBSCRIPTION_STATUSES.some((s) => s.value === status)) return { error: "Pick a status." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_subscription", {
    p_org: orgId,
    p_plan: plan,
    p_status: status,
    // Paid until the end of that day in India.
    p_plan_ends_at: endsAt ? `${endsAt}T23:59:59+05:30` : null,
    p_notes: str(fd, "admin_notes") || null
  });
  if (error) return { error: error.message };

  revalidatePath("/dashboard/admin", "layout");
  return { ok: true };
}
