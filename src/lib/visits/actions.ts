"use server";

import { revalidatePath } from "next/cache";
import { fromIstInputValue } from "@/lib/format";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export type VisitState = { ok?: boolean; error?: string; message?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};

function revalidate(leadId?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/visits");
  if (leadId) revalidatePath(`/dashboard/leads/${leadId}`);
}

/** Schedules a site visit for a lead. Moves an early-stage lead to "Visit scheduled". */
export async function scheduleVisit(leadId: string, _prev: VisitState, fd: FormData): Promise<VisitState> {
  if (!UUID.test(leadId)) return { error: "Lead not found." };
  const session = await getSession();
  const when = fromIstInputValue(str(fd, "scheduled_for"));
  if (!when) return { error: "Pick the date and time of the visit." };
  const propertyId = str(fd, "property_id");
  const supabase = await createClient();
  const { error } = await supabase.from("visits").insert({
    org_id: session.org.orgId,
    lead_id: leadId,
    property_id: UUID.test(propertyId) ? propertyId : null,
    scheduled_for: when,
    notes: str(fd, "notes") || null,
    assigned_to: session.userId,
    status: "scheduled"
  });
  if (error) return { error: error.message };
  await supabase
    .from("leads")
    .update({ status: "visit_scheduled", next_follow_up_at: when })
    .eq("id", leadId)
    .eq("org_id", session.org.orgId)
    .in("status", ["new", "contacted", "qualified", "follow_up"]);
  revalidate(leadId);
  return { ok: true, message: "Visit scheduled. It shows on Today and in Site visits." };
}

/** Marks a visit done (with the buyer's reaction), no-show or cancelled. */
export async function updateVisit(_prev: VisitState, fd: FormData): Promise<VisitState> {
  const session = await getSession();
  const id = str(fd, "id");
  const status = str(fd, "status");
  if (!UUID.test(id) || !["completed", "no_show", "cancelled"].includes(status)) return { error: "Unknown visit." };
  const feedback = str(fd, "feedback");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("visits")
    .update({
      status,
      feedback: status === "completed" && ["liked", "not_liked", "maybe"].includes(feedback) ? feedback : null,
      feedback_reason: str(fd, "feedback_reason") || null
    })
    .eq("id", id)
    .eq("org_id", session.org.orgId)
    .select("lead_id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You can't edit this visit." };
  const leadId = data[0].lead_id as string | null;
  if (leadId && status === "completed") {
    const label = feedback === "liked" ? "liked it" : feedback === "not_liked" ? "didn't like it" : "is unsure";
    const reason = str(fd, "feedback_reason");
    await supabase.from("lead_interactions").insert({
      org_id: session.org.orgId,
      lead_id: leadId,
      kind: "visit",
      note: `Site visit done: buyer ${label}${reason ? `. ${reason}` : ""}`
    });
  }
  revalidate(leadId ?? undefined);
  return { ok: true };
}
