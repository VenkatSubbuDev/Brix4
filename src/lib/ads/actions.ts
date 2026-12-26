"use server";

import { revalidatePath } from "next/cache";
import { canonicalCity } from "@/lib/india-locations";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

export type AdState = { ok?: boolean; error?: string };

/** Sends an ad to Brix4 for approval. The database checks every rule again. */
export async function createAd(_prev: AdState, fd: FormData): Promise<AdState> {
  const { org } = await getSession();
  const [kind, id] = str(fd, "target").split(":");
  if (!["property", "project", "agency"].includes(kind)) return { error: "Pick what to advertise." };
  const target = kind === "agency" ? org.orgId : id;
  if (!target || !UUID.test(target)) return { error: "Pick what to advertise." };
  const city = canonicalCity(str(fd, "city"));
  if (!city) return { error: "Pick a city." };
  const product = str(fd, "product");
  const audience = str(fd, "audience");
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_ad", {
    p_org: org.orgId,
    p_target_kind: kind,
    p_target: target,
    p_city: city,
    p_listing_kind: audience === "sale" || audience === "rent" ? audience : null,
    p_product: product === "free" ? "ad_week" : product,
    p_free: product === "free"
  });
  if (error) return { error: error.message };
  revalidatePath("/dashboard/ads");
  return { ok: true };
}

export async function withdrawAd(_prev: AdState, fd: FormData): Promise<AdState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_ad", { p_ad: str(fd, "id") });
  revalidatePath("/dashboard/ads");
  return error ? { error: error.message } : { ok: true };
}

/** Brix4 staff: approve, reject or stop (the last two need a reason). */
export async function reviewAd(_prev: AdState, fd: FormData): Promise<AdState> {
  const session = await getSession();
  if (!session.isPlatformAdmin) return { error: "Only Brix4 admins can do this." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_review_ad", { p_ad: str(fd, "id"), p_action: str(fd, "action"), p_note: str(fd, "note") || null });
  revalidatePath("/dashboard/admin/ads");
  return error ? { error: error.message } : { ok: true };
}
