"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseIndianAmount } from "@/lib/format";
import { canonicalCity, stateByName, stateForCity } from "@/lib/india-locations";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { AMENITIES, FACINGS, FURNISHING, LISTING_PROPERTY_TYPES, PARKING, isPropertyStatus } from "./constants";

export type PropertyActionState = { ok?: boolean; error?: string; message?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const optional = (fd: FormData, key: string) => str(fd, key) || null;
const int = (fd: FormData, key: string) => {
  const n = Number.parseInt(str(fd, key), 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const oneOf = <T extends readonly { value: string }[]>(list: T, v: string) => (list.some((x) => x.value === v) ? v : null);

function fieldsFromForm(fd: FormData) {
  const title = str(fd, "title");
  const city = canonicalCity(str(fd, "city"));
  const state = stateByName(str(fd, "state"))?.name ?? stateForCity(city)?.name ?? null;
  const price = parseIndianAmount(str(fd, "price"));
  const type = oneOf(LISTING_PROPERTY_TYPES, str(fd, "property_type"));
  const status = str(fd, "status");
  if (!title) return { error: "Give the listing a title, like “3 BHK in Prestige Lakeside”." };
  if (!type) return { error: "Pick the property type." };
  if (!city) return { error: "Enter the city." };
  if (!price) return { error: "Enter the price, like 85 L, 1.2 Cr or 45000." };
  const commission = Number.parseFloat(str(fd, "commission_pct"));
  const possession = str(fd, "possession");
  const market = str(fd, "market");
  const video = str(fd, "video_url");
  if (video && !/^https:\/\/\S+$/.test(video)) return { error: "The video link must start with https:// (YouTube or Google Drive)." };
  const pets = str(fd, "pets_allowed");
  const available = str(fd, "available_from");

  return {
    fields: {
      title,
      property_type: type,
      listing_kind: str(fd, "listing_kind") === "rent" ? "rent" : "sale",
      market: market === "resale" || market === "new_project" ? market : null,
      city,
      state,
      locality: optional(fd, "locality"),
      price,
      status: isPropertyStatus(status) ? status : "available",
      bedrooms: int(fd, "bedrooms"),
      bathrooms: int(fd, "bathrooms"),
      area_sqft: int(fd, "area_sqft"),
      description: optional(fd, "description"),
      project_name: optional(fd, "project_name"),
      // Only sent when the agency has projects; leave the link alone otherwise.
      ...(fd.has("project_id") ? { project_id: UUID.test(str(fd, "project_id")) ? str(fd, "project_id") : null } : {}),
      tower: optional(fd, "tower"),
      floor_number: int(fd, "floor_number"),
      unit_number: optional(fd, "unit_number"),
      facing: oneOf(FACINGS, str(fd, "facing")),
      furnishing: oneOf(FURNISHING, str(fd, "furnishing")),
      possession: possession === "ready" || possession === "under_construction" ? possession : null,
      rera_number: optional(fd, "rera_number"),
      amenities: fd.getAll("amenities").filter((a): a is string => typeof a === "string" && AMENITIES.some((x) => x.value === a)),
      video_url: video ? video.slice(0, 500) : null,
      maintenance_monthly: parseIndianAmount(str(fd, "maintenance_monthly")),
      deposit: parseIndianAmount(str(fd, "deposit")),
      available_from: /^\d{4}-\d{2}-\d{2}$/.test(available) ? available : null,
      parking: oneOf(PARKING, str(fd, "parking")),
      pets_allowed: pets === "yes" ? true : pets === "no" ? false : null,
      is_public: fd.get("is_public") === "on"
    },
    owner: {
      owner_name: optional(fd, "owner_name"),
      owner_phone: optional(fd, "owner_phone"),
      owner_notes: optional(fd, "owner_notes"),
      commission_pct: Number.isFinite(commission) && commission >= 0 && commission <= 100 ? commission : null
    }
  };
}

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
  if (error) return { error: error.message };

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
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You can't edit this listing." };

  const { error: ownerError } = await supabase
    .from("property_private")
    .upsert({ ...parsed.owner, property_id: id, org_id: session.org.orgId }, { onConflict: "property_id" });
  if (ownerError) return { error: `Listing saved, but the owner details weren't: ${ownerError.message}` };

  revalidateProperties(id);
  return { ok: true, message: "Saved." };
}

export async function deleteProperty(id: string) {
  if (!UUID.test(id)) return;
  const session = await getSession();
  const supabase = await createClient();
  await supabase.from("properties").delete().eq("id", id).eq("org_id", session.org.orgId);
  revalidateProperties();
  redirect("/dashboard/properties");
}
