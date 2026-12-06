import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_TEMPLATES, type MessageTemplate } from "@/lib/templates";

export type OrgProfile = {
  id: string;
  name: string;
  slug: string | null;
  city: string | null;
  state: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  rera_agent_number: string | null;
  about: string | null;
  plan: string;
};

/** The active agency's public profile (site slug, contact numbers, plan). */
export const getOrgProfile = cache(async (orgId: string): Promise<OrgProfile | null> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("organizations")
    .select("id, name, slug, city, state, phone, whatsapp_number, rera_agent_number, about, plan")
    .eq("id", orgId)
    .maybeSingle();
  return (data as OrgProfile | null) ?? null;
});

export async function getTemplates(orgId: string): Promise<{ templates: MessageTemplate[]; saved: boolean }> {
  const supabase = await createClient();
  const { data } = await supabase.from("message_templates").select("id, name, body").eq("org_id", orgId).order("created_at");
  return data?.length ? { templates: data, saved: true } : { templates: DEFAULT_TEMPLATES, saved: false };
}

/** The agency's lead import key (created on first use). Owners and managers only. */
export async function getInboundKey(orgId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_inbound_key", { p_org: orgId });
  return error ? null : (data as string);
}
