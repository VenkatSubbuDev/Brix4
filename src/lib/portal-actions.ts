"use server";

import { createClient } from "@/lib/supabase/server";
import type { InquiryState } from "@/lib/inquiry-actions";

/** Contact form on a portal listing. The listing's agency gets the lead (database function submit_portal_inquiry). */
export async function submitPortalInquiry(propertyId: string, _prev: InquiryState, fd: FormData): Promise<InquiryState> {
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

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_portal_inquiry", {
    p_property_id: propertyId,
    p_name: name,
    p_phone: phone,
    p_message: get("message").slice(0, 1000) || null
  });
  if (error) {
    if (error.message.includes("phone")) return { error: "Please enter a valid mobile number." };
    if (error.message.includes("no longer available")) return { error: "This property is no longer available." };
    return { error: "Couldn't send. Please call or WhatsApp the agent instead." };
  }
  return { ok: true };
}
