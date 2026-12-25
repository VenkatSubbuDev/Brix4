"use server";

import { contactPhone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export type ContactTarget = { kind: "property" | "project"; id: string } | { kind: "agency"; slug: string };

/** Keeps "this person opened this page" in their own activity. Agents never see it. */
export async function recordView(kind: "property" | "project", id: string) {
  const supabase = await createClient();
  await supabase.rpc("record_view", { p_kind: kind, p_id: id });
}

/** A tap on Call or WhatsApp becomes a lead for the agent (database function record_contact, which skips repeats). */
export async function recordContact(target: ContactTarget, channel: "call" | "whatsapp") {
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_contact", {
    p_kind: target.kind,
    p_channel: channel,
    p_id: target.kind === "agency" ? null : target.id,
    p_slug: target.kind === "agency" ? target.slug : null
  });
  if (error) console.error("record_contact", error.message);
}

export type DetailsState = { ok?: boolean; error?: string };

/** Name and mobile number on the visitor's own profile. The number is not checked with an OTP, so never call it verified. */
export async function saveMyDetails(_prev: DetailsState, fd: FormData): Promise<DetailsState> {
  const name = String(fd.get("name") ?? "").trim().slice(0, 120);
  const phone = contactPhone(String(fd.get("phone") ?? ""));
  if (!name) return { error: "Please enter your name." };
  if (!phone) return { error: "Please enter a 10-digit mobile number." };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return { error: "Please sign in again." };
  const { data: rows, error } = await supabase.from("profiles").update({ full_name: name, phone }).eq("id", data.claims.sub).select("id");
  return error || !rows?.length ? { error: "Couldn't save. Please try again." } : { ok: true };
}
