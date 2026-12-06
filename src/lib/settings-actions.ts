"use server";

import { revalidatePath } from "next/cache";
import { canonicalCity, stateByName, stateForCity } from "@/lib/india-locations";
import { getSession } from "@/lib/session";
import { RESERVED_SLUGS, SLUG_PATTERN, toSlug } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

export type SettingsState = { ok?: boolean; error?: string; message?: string };

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};

/** Agency profile and public site address. Owners only (RLS also enforces this). */
export async function updateAgencyProfile(_prev: SettingsState, fd: FormData): Promise<SettingsState> {
  const session = await getSession();
  if (session.org.role !== "owner") return { error: "Only the agency owner can change these." };

  const name = str(fd, "name");
  if (!name) return { error: "Enter the agency name." };
  const slugInput = str(fd, "slug");
  const slug = slugInput ? toSlug(slugInput) : null;
  if (slug && (!SLUG_PATTERN.test(slug) || slug.length < 3)) return { error: "Site address needs at least 3 letters or numbers." };
  if (slug && RESERVED_SLUGS.includes(slug)) return { error: `“${slug}” is reserved. Pick another site address.` };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizations")
    .update({
      name,
      slug,
      city: canonicalCity(str(fd, "city")) || null,
      state: stateByName(str(fd, "state"))?.name ?? stateForCity(str(fd, "city"))?.name ?? null,
      phone: str(fd, "phone") || null,
      whatsapp_number: str(fd, "whatsapp_number") || null,
      rera_agent_number: str(fd, "rera_agent_number") || null,
      about: str(fd, "about").slice(0, 1000) || null
    })
    .eq("id", session.org.orgId)
    .select("id");
  if (error) {
    if (error.code === "23505") return { error: `“${slug}” is already taken. Try another site address.` };
    return { error: error.message };
  }
  if (!data?.length) return { error: "Only the agency owner can change these." };

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Saved." };
}

export async function saveTemplate(_prev: SettingsState, fd: FormData): Promise<SettingsState> {
  const session = await getSession();
  const name = str(fd, "name");
  const body = str(fd, "body");
  if (!name || !body) return { error: "Give the template a name and a message." };
  if (body.length > 1000) return { error: "Keep the message under 1000 characters." };

  const supabase = await createClient();
  const { error } = await supabase.from("message_templates").insert({ org_id: session.org.orgId, name, body });
  if (error) return { error: error.message };
  revalidatePath("/dashboard/settings");
  return { ok: true, message: "Template added." };
}

export async function deleteTemplate(id: string) {
  const session = await getSession();
  const supabase = await createClient();
  await supabase.from("message_templates").delete().eq("id", id).eq("org_id", session.org.orgId);
  revalidatePath("/dashboard/settings");
}

/** A new lead import address; the old one stops working. */
export async function rotateInboundKey() {
  const session = await getSession();
  if (!session.canSeeAllLeads) return;
  const supabase = await createClient();
  await supabase.rpc("get_inbound_key", { p_org: session.org.orgId, p_rotate: true });
  revalidatePath("/dashboard/settings");
}
