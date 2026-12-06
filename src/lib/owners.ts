import { normalizeIndianPhone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export type OwnerListing = { id: string; title: string; locality: string | null; city: string; status: string; price: number; listing_kind: string };
export type Owner = { key: string; name: string | null; phone: string | null; notes: string[]; listings: OwnerListing[] };

/**
 * Property owners from the private owner details on listings, one row per owner (same phone = same owner),
 * so a broker can see everyone whose property they hold and call them about new buyers.
 */
export async function listOwners(orgId: string, q?: string): Promise<Owner[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("property_private")
    .select("owner_name, owner_phone, owner_notes, properties(id, title, locality, city, status, price, listing_kind)")
    .eq("org_id", orgId)
    .or("owner_name.not.is.null,owner_phone.not.is.null")
    .limit(2000);
  if (error) throw error;

  const owners = new Map<string, Owner>();
  for (const row of (data ?? []) as unknown as {
    owner_name: string | null;
    owner_phone: string | null;
    owner_notes: string | null;
    properties: OwnerListing | null;
  }[]) {
    const phone = normalizeIndianPhone(row.owner_phone);
    const key = phone ?? `name:${(row.owner_name ?? "").trim().toLowerCase()}`;
    const owner = owners.get(key) ?? { key, name: row.owner_name?.trim() || null, phone: row.owner_phone, notes: [], listings: [] };
    if (!owner.name && row.owner_name) owner.name = row.owner_name.trim();
    if (row.owner_notes) owner.notes.push(row.owner_notes);
    if (row.properties) owner.listings.push(row.properties);
    owners.set(key, owner);
  }

  let list = [...owners.values()];
  const needle = q?.trim().toLowerCase();
  if (needle) {
    const digits = needle.replace(/\D/g, "");
    list = list.filter(
      (o) =>
        o.name?.toLowerCase().includes(needle) ||
        (digits.length >= 4 && (o.phone ?? "").replace(/\D/g, "").includes(digits)) ||
        o.listings.some((l) => `${l.title} ${l.locality ?? ""} ${l.city}`.toLowerCase().includes(needle))
    );
  }
  return list.sort((a, b) => b.listings.length - a.listings.length || (a.name ?? "").localeCompare(b.name ?? ""));
}
