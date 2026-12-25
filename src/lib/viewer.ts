import { cache } from "react";
import { contactPhone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export type Viewer = { id: string; name: string; phone: string };

/** The signed-in visitor of brix4.com with the name and number agents get when they are contacted; null when signed out. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return null;
  const { data: p } = await supabase.from("profiles").select("full_name, phone").eq("id", id).maybeSingle();
  return { id, name: (p?.full_name as string | null)?.trim() ?? "", phone: contactPhone(p?.phone as string | null) ?? "" };
});
