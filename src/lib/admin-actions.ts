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

async function adminRpc(fn: string, args: Record<string, unknown>) {
  const session = await getSession();
  if (!session.isPlatformAdmin) throw new Error("Only Brix4 admins can do this.");
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/admin", "layout");
}

const MODERATE_ACTIONS = ["approve", "verify", "unverify", "hide"] as const;

/** approve (reviewed), verify (badge), unverify, hide (off the portal). */
export async function moderateListing(fd: FormData) {
  const action = str(fd, "action");
  if (!MODERATE_ACTIONS.includes(action as (typeof MODERATE_ACTIONS)[number])) throw new Error("Unknown action");
  await adminRpc("admin_moderate_listing", { p_id: str(fd, "id"), p_action: action });
}

export async function verifyAgency(fd: FormData) {
  await adminRpc("admin_verify_agency", { p_org: str(fd, "org_id"), p_verified: str(fd, "verified") === "yes" });
}

export async function hideReview(fd: FormData) {
  await adminRpc("admin_hide_review", { p_id: str(fd, "id"), p_hidden: str(fd, "hidden") === "yes" });
}

export async function hideLocalityReview(fd: FormData) {
  await adminRpc("admin_hide_locality_review", { p_id: str(fd, "id"), p_hidden: str(fd, "hidden") === "yes" });
}

/** Price (in rupees) and on/off for a plan or featured product. */
export async function updateProduct(fd: FormData) {
  const session = await getSession();
  if (!session.isPlatformAdmin) return;
  const rupees = Number(str(fd, "price"));
  if (!Number.isFinite(rupees) || rupees < 1) return;
  const supabase = await createClient();
  await supabase.rpc("admin_update_product", {
    p_code: str(fd, "code"),
    p_price_paise: Math.round(rupees * 100),
    p_active: fd.get("active") === "on"
  });
  revalidatePath("/dashboard/admin/pricing");
}

/** Live-listing limit (blank = unlimited) and featured weeks a month for a plan. */
export async function updatePlanLimits(fd: FormData) {
  const session = await getSession();
  if (!session.isPlatformAdmin) return;
  const listings = str(fd, "public_listings");
  const credits = Number.parseInt(str(fd, "featured_credits"), 10);
  const supabase = await createClient();
  await supabase.rpc("admin_update_plan_limits", {
    p_plan: str(fd, "plan"),
    p_public_listings: listings === "" ? null : Math.max(0, Number.parseInt(listings, 10) || 0),
    p_featured_credits: Number.isFinite(credits) && credits >= 0 ? credits : 0
  });
  revalidatePath("/dashboard/admin/pricing");
}

/** The launch button: opens the public site to everyone (see src/lib/launch.ts). */
export async function launchSite() {
  await adminRpc("launch_site", {});
  revalidatePath("/", "layout");
}
