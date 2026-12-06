"use server";

import { revalidatePath } from "next/cache";
import { CAMPAIGN_SOURCES } from "@/lib/campaign-sources";
import { parseIndianAmount } from "@/lib/format";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export type CampaignState = { ok?: boolean; error?: string; message?: string };

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function addCampaign(_prev: CampaignState, fd: FormData): Promise<CampaignState> {
  const session = await getSession();
  if (!session.canSeeAllLeads) return { error: "Only owners and managers can add campaigns." };
  const title = str(fd, "title");
  const source = str(fd, "source");
  const started = str(fd, "started_on");
  const ended = str(fd, "ended_on");
  if (!title) return { error: "Give the campaign a name." };
  if (!(CAMPAIGN_SOURCES as readonly string[]).includes(source)) return { error: "Pick where the leads come from." };
  if (!DATE.test(started)) return { error: "Pick a start date." };
  if (ended && (!DATE.test(ended) || ended < started)) return { error: "The end date must be after the start date." };
  const budget = str(fd, "budget") ? parseIndianAmount(str(fd, "budget")) : null;
  if (str(fd, "budget") && budget == null) return { error: "Enter the amount spent, e.g. 15000 or 1.5 lakh." };

  const supabase = await createClient();
  const { error } = await supabase.from("campaigns").insert({
    org_id: session.org.orgId,
    title: title.slice(0, 120),
    source,
    channel: source,
    budget,
    started_on: started,
    ended_on: ended || null,
    notes: str(fd, "notes").slice(0, 1000) || null,
    status: "active"
  });
  if (error) return { error: error.message };
  revalidatePath("/dashboard/campaigns");
  return { ok: true, message: "Campaign added." };
}

export async function deleteCampaign(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("campaigns").delete().eq("id", str(fd, "id"));
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/campaigns");
}
