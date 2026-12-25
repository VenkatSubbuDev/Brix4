"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { availabilityUpdate, type AvailabilityChoice } from "./availability";
import { fieldsFromForm, listingError } from "./form-fields";

export type PropertyActionState = { ok?: boolean; error?: string; message?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function revalidateProperties(id?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/properties");
  if (id) revalidatePath(`/dashboard/properties/${id}`);
}

export async function createProperty(_prev: PropertyActionState, fd: FormData): Promise<PropertyActionState> {
  const session = await getSession();
  const parsed = fieldsFromForm(fd);
  if (!parsed.fields) return { error: parsed.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("properties")
    .insert({ ...parsed.fields, org_id: session.org.orgId })
    .select("id")
    .single();
  if (error) return { error: listingError(error.message) };

  const { error: ownerError } = await supabase
    .from("property_private")
    .insert({ ...parsed.owner, property_id: data.id, org_id: session.org.orgId });
  if (ownerError) return { error: `Listing saved, but the owner details weren't: ${ownerError.message}` };

  revalidateProperties();
  redirect(`/dashboard/properties/${data.id}`);
}

export async function updateProperty(id: string, _prev: PropertyActionState, fd: FormData): Promise<PropertyActionState> {
  if (!UUID.test(id)) return { error: "Listing not found." };
  const session = await getSession();
  const parsed = fieldsFromForm(fd);
  if (!parsed.fields) return { error: parsed.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("properties")
    .update(parsed.fields)
    .eq("id", id)
    .eq("org_id", session.org.orgId)
    .select("id");
  if (error) return { error: listingError(error.message) };
  if (!data?.length) return { error: "You can't edit this listing." };

  const { error: ownerError } = await supabase
    .from("property_private")
    .upsert({ ...parsed.owner, property_id: id, org_id: session.org.orgId }, { onConflict: "property_id" });
  if (ownerError) return { error: `Listing saved, but the owner details weren't: ${ownerError.message}` };

  revalidateProperties(id);
  return { ok: true, message: "Saved." };
}

/** Still available, sold, rented (with the day it is free again) or show again. */
export async function setAvailability(id: string, choice: AvailabilityChoice, freeFrom?: string): Promise<{ error?: string }> {
  if (!UUID.test(id) || !["still", "sold", "rented", "show"].includes(choice)) return { error: "Listing not found." };
  const orgId = (await getSession()).org.orgId;
  const supabase = await createClient();
  const { data, error } = await supabase.from("properties").update(availabilityUpdate(choice, freeFrom)).eq("id", id).eq("org_id", orgId).select("id");
  if (error) return { error: listingError(error.message) };
  if (!data?.length) return { error: "You can't edit this listing." };
  revalidateProperties(id);
  revalidatePath(`/property/${id}`);
  return {};
}

export async function deleteProperty(id: string) {
  if (!UUID.test(id)) return;
  const session = await getSession();
  const supabase = await createClient();
  await supabase.from("properties").delete().eq("id", id).eq("org_id", session.org.orgId);
  revalidateProperties();
  redirect("/dashboard/properties");
}
