"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { localLink, portalLink } from "@/lib/notifications";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function markAllRead() {
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  revalidatePath("/dashboard", "layout");
}

/** Open a notification: mark it read and go to its page. */
export async function openNotification(id: string) {
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).select("link").maybeSingle();
  revalidatePath("/dashboard", "layout");
  redirect(localLink((data?.link as string | null) ?? null) ?? "/dashboard/notifications");
}

/** brix4.com (buyers and private owners): mark read and open. */
export async function openPortalNotification(id: string) {
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).select("link").maybeSingle();
  revalidatePath("/account/notifications");
  redirect(portalLink((data?.link as string | null) ?? null) ?? "/account/notifications");
}

export async function markAllReadPortal() {
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  revalidatePath("/account/notifications");
}
