import { createClient } from "@/lib/supabase/server";

export type UnitType = { bhk: number | null; area_min: number | null; area_max: number | null; price_min: number | null; price_max: number | null };

export type Project = {
  id: string;
  org_id: string;
  name: string;
  builder: string | null;
  city: string;
  state: string | null;
  locality: string | null;
  rera_number: string | null;
  stage: "upcoming" | "under_construction" | "ready";
  possession_date: string | null;
  description: string | null;
  amenities: string[];
  unit_types: UnitType[];
  total_units: number | null;
  land_acres: number | null;
  hero_image_url: string | null;
  media_urls: string[];
  brochure_url: string | null;
  video_url: string | null;
  is_public: boolean;
  updated_at: string;
};

const COLUMNS =
  "id, org_id, name, builder, city, state, locality, rera_number, stage, possession_date, description, amenities, unit_types, total_units, land_acres, hero_image_url, media_urls, brochure_url, video_url, is_public, updated_at";

export async function getProjects(orgId: string): Promise<(Project & { listings: number })[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").select(`${COLUMNS}, properties(count)`).eq("org_id", orgId).order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((p) => {
    const { properties, ...rest } = p as unknown as Project & { properties: { count: number }[] };
    return { ...rest, listings: properties?.[0]?.count ?? 0 };
  });
}

export async function getProject(orgId: string, id: string): Promise<Project | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select(COLUMNS).eq("org_id", orgId).eq("id", id).maybeSingle();
  return (data as Project | null) ?? null;
}

/** Names for the "Project" picker on the listing form. */
export async function getProjectOptions(orgId: string): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select("id, name").eq("org_id", orgId).order("name");
  return data ?? [];
}
