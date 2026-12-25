// Data for the home seeker's account screens. Same tables as brix4.com/account and /my-listings; RLS returns own rows only.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { addRecent, mergeSaved, searchArgs, searchLabel, searchQuery, fullFilters, type AppSearch, type SearchFilters } from "./buyer-logic";
import { getSaved, setSaved, type Listing } from "./portal";
import { contactPhone, AVAILABILITY_COLUMNS, type AvailabilityFields } from "./shared";
import { supabase } from "./supabase";

// ---------------------------------------------------------------------------
// Shortlist: on the phone, and in the account once signed in
// ---------------------------------------------------------------------------

const SYNCED_KEY = "brix4-saved-user";

/** Brings the phone's shortlist and the account's together. Returns the list to show. */
export async function syncShortlist(userId: string): Promise<string[]> {
  const [local, syncedFor, { data, error }] = await Promise.all([
    getSaved(),
    AsyncStorage.getItem(SYNCED_KEY),
    supabase.from("buyer_shortlist").select("property_id").order("created_at", { ascending: false })
  ]);
  if (error) return local;
  const merged = mergeSaved({ local, account: (data ?? []).map((r) => r.property_id as string), syncedFor, userId });
  for (const id of merged.upload) await pushSaved(userId, id, true); // one by one: a deleted listing must not block the rest
  await setSaved(merged.list);
  await AsyncStorage.setItem(SYNCED_KEY, userId);
  return merged.list;
}

async function pushSaved(userId: string, id: string, on: boolean) {
  const table = supabase.from("buyer_shortlist");
  const { error } = on
    ? await table.upsert({ user_id: userId, property_id: id }, { onConflict: "user_id,property_id", ignoreDuplicates: true })
    : await table.delete().eq("property_id", id);
  return !error;
}

/** Copies one heart tap to the account. Signed out or offline, it is noted so the next sync merges the two lists. */
export async function pushSavedChange(userId: string | undefined, id: string, on: boolean) {
  if (userId && (await pushSaved(userId, id, on).catch(() => false))) return;
  const last = await AsyncStorage.getItem(SYNCED_KEY);
  if (last && !last.startsWith("!")) await AsyncStorage.setItem(SYNCED_KEY, `!${last}`);
}

// ---------------------------------------------------------------------------
// Recently viewed (on this phone only)
// ---------------------------------------------------------------------------

const RECENT_KEY = "brix4-recent";

export async function getRecent(): Promise<string[]> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(RECENT_KEY)) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export async function recordViewed(id: string) {
  await AsyncStorage.setItem(RECENT_KEY, JSON.stringify(addRecent(await getRecent(), id)));
}

export const clearRecent = () => AsyncStorage.removeItem(RECENT_KEY);

const COMPARE_KEY = "brix4-compare";

export async function getCompare(): Promise<string[]> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(COMPARE_KEY)) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export const setCompare = (ids: string[]) => AsyncStorage.setItem(COMPARE_KEY, JSON.stringify(ids));

// ---------------------------------------------------------------------------
// The name and number agents get, and what the buyer opened or contacted
// ---------------------------------------------------------------------------

export type ContactDetails = { name: string; phone: string };

export async function getContactDetails(userId: string): Promise<ContactDetails> {
  const { data, error } = await supabase.from("profiles").select("full_name, phone").eq("id", userId).maybeSingle();
  if (error) throw error;
  return { name: ((data?.full_name as string | null) ?? "").trim(), phone: contactPhone(data?.phone as string | null) ?? "" };
}

/** Returns an error message, or null. The number is not checked with an OTP, so never call it verified. */
export async function saveContactDetails(userId: string, d: ContactDetails): Promise<string | null> {
  const phone = contactPhone(d.phone);
  if (!d.name.trim()) return "Please enter your name.";
  if (!phone) return "Please enter a 10-digit mobile number.";
  const { error } = await supabase.from("profiles").update({ full_name: d.name.trim().slice(0, 120), phone }).eq("id", userId);
  return error ? "Couldn't save. Please try again." : null;
}

const ASKED_KEY = "brix4-details-asked";

/** True the first time this person signs in on this phone without a name or number. */
export async function shouldAskDetails(userId: string): Promise<boolean> {
  if ((await AsyncStorage.getItem(ASKED_KEY)) === userId) return false;
  const d = await getContactDetails(userId);
  if (d.name && d.phone) return false;
  await AsyncStorage.setItem(ASKED_KEY, userId);
  return true;
}

/** Kept in the buyer's own activity. Agents never see it. */
export async function recordView(id: string) {
  await supabase.rpc("record_view", { p_kind: "property", p_id: id });
}

/** A tap on Call or WhatsApp becomes a lead for the agent; the database skips repeats within a day. */
export async function recordContact(id: string, channel: "call" | "whatsapp") {
  await supabase.rpc("record_contact", { p_kind: "property", p_channel: channel, p_id: id });
}

// ---------------------------------------------------------------------------
// Enquiries and site visits
// ---------------------------------------------------------------------------

/** Returns an error message, or null when the visit is requested. */
export async function bookVisit(propertyId: string, d: ContactDetails, when: Date, note: string): Promise<string | null> {
  const { error } = await supabase.rpc("book_portal_visit", {
    p_property_id: propertyId,
    p_name: d.name,
    p_phone: d.phone,
    p_when: when.toISOString(),
    p_message: note.trim().slice(0, 1000) || null
  });
  if (!error) return null;
  if (/later today|8 am|sign in|no longer available|phone/i.test(error.message)) return error.message;
  return "Couldn't book. Please call or WhatsApp instead.";
}

export type Enquiry = {
  id: string;
  property_id: string | null;
  title: string;
  agency_name: string;
  agency_phone: string | null;
  agency_whatsapp: string | null;
  message: string | null;
  created_at: string;
  visit_at: string | null;
};

export async function getEnquiries(): Promise<Enquiry[]> {
  const { data, error } = await supabase
    .from("buyer_enquiries")
    .select("id, property_id, title, agency_name, agency_phone, agency_whatsapp, message, created_at, visit_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as Enquiry[];
}

// ---------------------------------------------------------------------------
// Saved searches
// ---------------------------------------------------------------------------

export type SavedSearch = { id: string; label: string; query: string; filters: Partial<SearchFilters>; alerts: boolean };
const MAX_SEARCHES = 20;

export async function getSearches(): Promise<SavedSearch[]> {
  const { data, error } = await supabase.from("buyer_searches").select("id, label, query, filters, alerts").order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as SavedSearch[];
}

/** Saves the current search to the account. Returns an error message, or null. */
export async function saveSearch(userId: string, f: AppSearch): Promise<string | null> {
  const { count } = await supabase.from("buyer_searches").select("id", { count: "exact", head: true });
  if ((count ?? 0) >= MAX_SEARCHES) return `You can keep ${MAX_SEARCHES} searches. Remove one in Account first.`;
  const { error } = await supabase
    .from("buyer_searches")
    .insert({ user_id: userId, query: searchQuery(f), label: searchLabel(f).slice(0, 200), filters: fullFilters(f) });
  if (error?.code === "23505") return "You've already saved this search.";
  return error ? "Couldn't save the search. Try again." : null;
}

export async function setSearchAlerts(id: string, on: boolean) {
  const { error } = await supabase.from("buyer_searches").update({ alerts: on }).eq("id", id);
  if (error) throw error;
}

export async function removeSearch(id: string) {
  const { error } = await supabase.from("buyer_searches").delete().eq("id", id);
  if (error) throw error;
}

export async function runSearch(filters: Partial<SearchFilters>, limit = 60): Promise<{ listings: Listing[]; total: number }> {
  const { data, error } = await supabase.rpc("portal_search", searchArgs(filters, limit));
  if (error) throw error;
  const rows = (data ?? []) as (Listing & { total_count: number })[];
  return { listings: rows.map((r) => ({ ...r, price: Number(r.price) })), total: Number(rows[0]?.total_count ?? 0) };
}

// ---------------------------------------------------------------------------
// Properties the user posted as a private owner
// ---------------------------------------------------------------------------

export type OwnerListing = AvailabilityFields & {
  id: string;
  title: string;
  price: number;
  listing_kind: "sale" | "rent";
  locality: string | null;
  city: string;
};
export type OwnerEnquiry = { id: string; full_name: string; phone: string | null; created_at: string; property_id: string | null };

/** null when the user has never posted as an owner. */
/** The account a private owner's listings belong to, or null before their first post. */
export async function getOwnerOrg(userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("organization_members")
    .select("org_id, organizations!inner(kind)")
    .eq("user_id", userId)
    .eq("organizations.kind", "owner")
    .limit(1);
  if (error) throw error;
  return (data?.[0]?.org_id as string | undefined) ?? null;
}

/** First post: the name and number buyers will see on the owner's listings. */
export async function setUpOwner(name: string, phone: string): Promise<{ orgId?: string; error?: string }> {
  const number = contactPhone(phone);
  if (!name.trim()) return { error: "Please enter your name." };
  if (!number) return { error: "Please enter a 10-digit mobile number." };
  const { data, error } = await supabase.rpc("ensure_owner_account", { p_name: name.trim(), p_phone: number });
  return error ? { error: "Couldn't set up your account. Please try again." } : { orgId: data as string };
}

export async function getOwnerPosts(userId: string): Promise<{ orgId: string; listings: OwnerListing[]; enquiries: OwnerEnquiry[] } | null> {
  const orgId = await getOwnerOrg(userId);
  if (!orgId) return null;
  const [listings, enquiries] = await Promise.all([
    supabase
      .from("properties")
      .select("id, title, price, listing_kind, locality, city, status, is_public, " + AVAILABILITY_COLUMNS)
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
    supabase.from("leads").select("id, full_name, phone, created_at, property_id").eq("org_id", orgId).order("created_at", { ascending: false }).limit(100)
  ]);
  if (listings.error) throw listings.error;
  if (enquiries.error) throw enquiries.error;
  return {
    orgId,
    listings: ((listings.data ?? []) as unknown as OwnerListing[]).map((l) => ({ ...l, price: Number(l.price) })),
    enquiries: (enquiries.data ?? []) as OwnerEnquiry[]
  };
}
