"use server";

import { createClient } from "@/lib/supabase/server";

export type InquiryState = { ok?: boolean; error?: string };

/** Inquiry form on an agent's public site. The database function creates the lead (or notes a repeat). */
export async function submitInquiry(slug: string, _prev: InquiryState, fd: FormData): Promise<InquiryState> {
  const get = (k: string) => {
    const v = fd.get(k);
    return typeof v === "string" ? v.trim() : "";
  };
  // Bots fill every field; people don't see this one.
  if (get("company")) return { ok: true };

  const name = get("name");
  const phone = get("phone");
  if (!name) return { error: "Please enter your name." };
  if (phone.replace(/\D/g, "").length < 10) return { error: "Please enter a 10-digit mobile number." };
  const propertyId = get("property_id");

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_inquiry", {
    p_slug: slug,
    p_name: name,
    p_phone: phone,
    p_message: get("message") || null,
    p_property_id: /^[0-9a-f-]{36}$/i.test(propertyId) ? propertyId : null
  });
  if (error) return { error: error.message.includes("phone") ? "Please enter a valid mobile number." : "Couldn't send. Please call or WhatsApp instead." };
  return { ok: true };
}
