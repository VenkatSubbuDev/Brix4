import type { AvailabilityFields } from "@/lib/properties/availability";
import { createClient } from "@/lib/supabase/server";

// Private owners posting on brix4.com. Their listings live in an "owner" organization (kind = 'owner')
// that only they belong to; the agent app ignores it.

export type OwnerAccount = {
  userId: string;
  email: string | null;
  org: { id: string; name: string; phone: string | null } | null;
};

/** The signed-in user and their owner account, or null when signed out. */
export async function getOwnerAccount(): Promise<OwnerAccount | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;
  const { data: rows } = await supabase
    .from("organization_members")
    .select("org_id, organizations!inner(id, name, phone, kind)")
    .eq("user_id", userId)
    .eq("organizations.kind", "owner")
    .limit(1);
  const org = (rows?.[0]?.organizations as unknown as { id: string; name: string; phone: string | null } | undefined) ?? null;
  return { userId, email: (data.claims.email as string | undefined) ?? null, org: org ? { id: org.id, name: org.name, phone: org.phone } : null };
}

export type OwnerListing = AvailabilityFields & {
  id: string;
  title: string;
  price: number;
  locality: string | null;
  city: string;
  featured_until: string | null;
  media_urls: string[] | null;
  created_at: string;
};

export type OwnerEnquiry = {
  id: string;
  full_name: string;
  phone: string | null;
  created_at: string;
  property_id: string | null;
  note: string | null;
};

export async function getOwnerListings(orgId: string) {
  const supabase = await createClient();
  const [{ data: listings }, { data: leads }] = await Promise.all([
    supabase
      .from("properties")
      .select("id, title, price, listing_kind, locality, city, status, is_public, available_from, confirmed_at, freshness_asks, stale_hidden_at, featured_until, media_urls, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
    supabase
      .from("leads")
      .select("id, full_name, phone, created_at, property_id, lead_interactions(note, kind)")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(100)
  ]);
  const enquiries: OwnerEnquiry[] = (leads ?? []).map((l) => {
    const notes = (l.lead_interactions as unknown as { note: string | null; kind: string }[] | null) ?? [];
    return {
      id: l.id,
      full_name: l.full_name,
      phone: l.phone,
      created_at: l.created_at,
      property_id: l.property_id,
      note: notes.find((n) => n.kind === "note")?.note ?? null
    };
  });
  return { listings: (listings ?? []) as OwnerListing[], enquiries };
}
