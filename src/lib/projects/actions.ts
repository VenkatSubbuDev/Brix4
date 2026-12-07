"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseIndianAmount } from "@/lib/format";
import { canonicalCity, stateByName, stateForCity } from "@/lib/india-locations";
import { AMENITIES } from "@/lib/properties/constants";
import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { PROJECT_STAGES } from "./constants";
import type { UnitType } from "./queries";

export type ProjectActionState = { ok?: boolean; error?: string; message?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const num = (v: string) => {
  const n = Number.parseFloat(v.replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Unit rows come in as unit_bhk[], unit_area_min[] … (one entry per row; empty rows are dropped). */
function unitTypes(fd: FormData): UnitType[] {
  const col = (k: string) => fd.getAll(k).map((v) => (typeof v === "string" ? v.trim() : ""));
  const bhk = col("unit_bhk");
  return bhk
    .map((_, i) => ({
      bhk: num(bhk[i]) ? Math.round(num(bhk[i]) as number) : null,
      area_min: num(col("unit_area_min")[i] ?? ""),
      area_max: num(col("unit_area_max")[i] ?? ""),
      price_min: parseIndianAmount(col("unit_price_min")[i] ?? "") ?? null,
      price_max: parseIndianAmount(col("unit_price_max")[i] ?? "") ?? null
    }))
    .filter((u) => u.bhk || u.area_min || u.price_min)
    .slice(0, 20);
}

function fields(fd: FormData) {
  const name = str(fd, "name");
  const city = canonicalCity(str(fd, "city"));
  if (!name) return { error: "Enter the project name." };
  if (!city) return { error: "Enter the city." };
  const stage = str(fd, "stage");
  const possession = str(fd, "possession_date");
  const brochure = str(fd, "brochure_url");
  const video = str(fd, "video_url");
  if (video && !/^https:\/\/\S+$/.test(video)) return { error: "The video link must start with https://." };
  if (brochure && !/^https:\/\/\S+$/.test(brochure)) return { error: "The brochure link must start with https://." };
  const amenityValues: string[] = AMENITIES.map((a) => a.value);
  return {
    values: {
      name: name.slice(0, 160),
      builder: str(fd, "builder").slice(0, 160) || null,
      city,
      state: stateByName(str(fd, "state"))?.name ?? stateForCity(city)?.name ?? null,
      locality: str(fd, "locality").slice(0, 120) || null,
      rera_number: str(fd, "rera_number").slice(0, 80) || null,
      stage: PROJECT_STAGES.some((s) => s.value === stage) ? stage : "under_construction",
      possession_date: /^\d{4}-\d{2}(-\d{2})?$/.test(possession) ? (possession.length === 7 ? `${possession}-01` : possession) : null,
      description: str(fd, "description").slice(0, 5000) || null,
      amenities: fd.getAll("amenities").map(String).filter((a) => amenityValues.includes(a)),
      unit_types: unitTypes(fd),
      total_units: num(str(fd, "total_units")) ? Math.round(num(str(fd, "total_units")) as number) : null,
      land_acres: num(str(fd, "land_acres")),
      brochure_url: brochure || null,
      video_url: video || null,
      is_public: fd.get("is_public") === "on"
    }
  };
}

export async function createProject(_prev: ProjectActionState, fd: FormData): Promise<ProjectActionState> {
  const session = await getSession();
  const parsed = fields(fd);
  if ("error" in parsed) return { error: parsed.error };
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").insert({ ...parsed.values, org_id: session.org.orgId }).select("id").single();
  if (error) return { error: error.message };
  revalidatePath("/dashboard/projects");
  redirect(`/dashboard/projects/${data.id}?added=1`);
}

export async function updateProject(id: string, _prev: ProjectActionState, fd: FormData): Promise<ProjectActionState> {
  const session = await getSession();
  if (!UUID.test(id)) return { error: "Project not found." };
  const parsed = fields(fd);
  if ("error" in parsed) return { error: parsed.error };
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").update(parsed.values).eq("id", id).eq("org_id", session.org.orgId).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Project not found." };
  revalidatePath(`/dashboard/projects/${id}`);
  revalidatePath("/dashboard/projects");
  return { ok: true, message: "Saved." };
}

export async function deleteProject(id: string) {
  const session = await getSession();
  const supabase = await createClient();
  const { error } = await supabase.from("projects").delete().eq("id", id).eq("org_id", session.org.orgId);
  if (error) throw new Error(error.message);
  revalidatePath("/dashboard/projects");
  redirect("/dashboard/projects");
}
