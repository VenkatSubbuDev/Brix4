"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getOwnerAccount } from "@/lib/owner";
import type { PropertyActionState } from "@/lib/properties/actions";
import { availabilityUpdate, type AvailabilityChoice } from "@/lib/properties/availability";
import { fieldsFromForm, listingError, UUID } from "@/lib/properties/form-fields";
import { createClient } from "@/lib/supabase/server";

const LIMIT_HINT = "Take another listing off brix4.com first (untick “Show on brix4.com”).";

/** First step for an owner: their name and the mobile number buyers will call. */
export async function setupOwnerAccount(_prev: PropertyActionState, fd: FormData): Promise<PropertyActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ensure_owner_account", {
    p_name: String(fd.get("name") ?? ""),
    p_phone: String(fd.get("phone") ?? "")
  });
  if (error) return { error: error.message };
  revalidatePath("/my-listings");
  redirect(fd.get("next") === "new" ? "/my-listings/new" : "/my-listings");
}

async function ownerOrg() {
  const account = await getOwnerAccount();
  if (!account) redirect("/account/login?next=/my-listings");
  if (!account.org) redirect("/my-listings");
  return account.org.id;
}

export async function createOwnerListing(_prev: PropertyActionState, fd: FormData): Promise<PropertyActionState> {
  const orgId = await ownerOrg();
  const parsed = fieldsFromForm(fd);
  if (!parsed.fields) return { error: parsed.error };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("properties")
    .insert({ ...parsed.fields, project_id: null, org_id: orgId })
    .select("id")
    .single();
  if (error) return { error: listingError(error.message, LIMIT_HINT) };
  revalidatePath("/my-listings");
  redirect(`/my-listings/${data.id}?added=1`);
}

export async function updateOwnerListing(id: string, _prev: PropertyActionState, fd: FormData): Promise<PropertyActionState> {
  if (!UUID.test(id)) return { error: "Listing not found." };
  const orgId = await ownerOrg();
  const parsed = fieldsFromForm(fd);
  if (!parsed.fields) return { error: parsed.error };
  const supabase = await createClient();
  const { data, error } = await supabase.from("properties").update(parsed.fields).eq("id", id).eq("org_id", orgId).select("id");
  if (error) return { error: listingError(error.message, LIMIT_HINT) };
  if (!data?.length) return { error: "You can't edit this listing." };
  revalidatePath("/my-listings");
  revalidatePath(`/my-listings/${id}`);
  revalidatePath(`/property/${id}`);
  return { ok: true, message: "Saved." };
}

/** Still available, sold, rented (with the day it is free again) or show again. */
export async function setOwnerAvailability(id: string, choice: AvailabilityChoice, freeFrom?: string): Promise<{ error?: string }> {
  if (!UUID.test(id) || !["still", "sold", "rented", "show"].includes(choice)) return { error: "Listing not found." };
  const orgId = await ownerOrg();
  const supabase = await createClient();
  const { data, error } = await supabase.from("properties").update(availabilityUpdate(choice, freeFrom)).eq("id", id).eq("org_id", orgId).select("id");
  if (error) return { error: listingError(error.message, LIMIT_HINT) };
  if (!data?.length) return { error: "You can't edit this listing." };
  revalidatePath("/my-listings");
  revalidatePath(`/my-listings/${id}`);
  revalidatePath(`/property/${id}`);
  return {};
}

export async function deleteOwnerListing(id: string) {
  if (!UUID.test(id)) return;
  const orgId = await ownerOrg();
  const supabase = await createClient();
  await supabase.from("properties").delete().eq("id", id).eq("org_id", orgId);
  revalidatePath("/my-listings");
  redirect("/my-listings");
}
