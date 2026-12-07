"use server";

import { revalidatePath } from "next/cache";
import { parseFilters, type PortalFilters } from "@/lib/portal-format";
import { createClient } from "@/lib/supabase/server";

// Buyer accounts on brix4.com: shortlist and saved searches stored against the signed-in user (RLS: own rows only).

type SavedSearch = { query: string; label: string; savedAt: string; seenAt: string };
type Saved = { shortlist: string[]; searches: SavedSearch[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_SHORTLIST = 100;
const MAX_SEARCHES = 20;

async function signedIn() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  return userId ? { supabase, userId } : null;
}

function clean(input: Saved): Saved {
  const shortlist = [...new Set((Array.isArray(input?.shortlist) ? input.shortlist : []).map(String).filter((id) => UUID.test(id)))].slice(0, MAX_SHORTLIST);
  const seen = new Set<string>();
  const searches = (Array.isArray(input?.searches) ? input.searches : [])
    .filter((s) => s && typeof s.query === "string" && s.query.length <= 1000 && typeof s.label === "string" && s.label.trim())
    .filter((s) => !seen.has(s.query) && !!seen.add(s.query))
    .slice(0, MAX_SEARCHES)
    .map((s) => ({
      query: s.query,
      label: s.label.trim().slice(0, 200),
      savedAt: Number.isNaN(Date.parse(s.savedAt)) ? new Date().toISOString() : s.savedAt,
      seenAt: Number.isNaN(Date.parse(s.seenAt)) ? new Date().toISOString() : s.seenAt
    }));
  return { shortlist, searches };
}

/** Filters stored with a saved search, so the daily alert job can run it in the database. */
function filtersJson(query: string): Omit<PortalFilters, "page" | "sort"> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- alerts always sort by newest, from page 1
  const { page, sort, ...f } = parseFilters(Object.fromEntries(new URLSearchParams(query.replace(/^\?/, ""))));
  return f;
}

async function write(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, next: Saved) {
  const { data: rows } = await supabase.from("buyer_shortlist").select("property_id");
  const gone = (rows ?? []).map((r) => r.property_id as string).filter((id) => !next.shortlist.includes(id));
  if (gone.length) await supabase.from("buyer_shortlist").delete().in("property_id", gone);
  if (next.shortlist.length) {
    // A listing that was deleted makes the whole insert fail, so add them one batch and fall back to one by one.
    const all = next.shortlist.map((property_id) => ({ user_id: userId, property_id }));
    const { error } = await supabase.from("buyer_shortlist").upsert(all, { onConflict: "user_id,property_id", ignoreDuplicates: true });
    if (error) for (const row of all) await supabase.from("buyer_shortlist").upsert(row, { onConflict: "user_id,property_id", ignoreDuplicates: true });
  }

  const { data: searchRows } = await supabase.from("buyer_searches").select("query");
  const goneQueries = (searchRows ?? []).map((r) => r.query as string).filter((q) => !next.searches.some((s) => s.query === q));
  if (goneQueries.length) await supabase.from("buyer_searches").delete().in("query", goneQueries);
  const existing = new Set((searchRows ?? []).map((r) => r.query as string));
  for (const s of next.searches) {
    if (existing.has(s.query)) {
      await supabase.from("buyer_searches").update({ label: s.label, seen_at: s.seenAt }).eq("query", s.query);
    } else {
      await supabase
        .from("buyer_searches")
        .insert({ user_id: userId, query: s.query, label: s.label, filters: filtersJson(s.query), seen_at: s.seenAt, created_at: s.savedAt });
    }
  }
}

/** First sync after sign-in: merge this browser's lists with the account's, store and return the result. */
export async function syncSaved(local: Saved): Promise<Saved | null> {
  const auth = await signedIn();
  if (!auth) return null;
  const { supabase, userId } = auth;
  const mine = clean(local);
  const [{ data: shortRows }, { data: searchRows }] = await Promise.all([
    supabase.from("buyer_shortlist").select("property_id").order("created_at", { ascending: false }),
    supabase.from("buyer_searches").select("query, label, created_at, seen_at").order("created_at", { ascending: false })
  ]);
  const merged = clean({
    shortlist: [...mine.shortlist, ...(shortRows ?? []).map((r) => r.property_id as string)],
    searches: [
      ...mine.searches.map((s) => {
        const server = (searchRows ?? []).find((r) => r.query === s.query);
        return server && server.seen_at > s.seenAt ? { ...s, seenAt: server.seen_at as string } : s;
      }),
      ...(searchRows ?? []).map((r) => ({ query: r.query as string, label: r.label as string, savedAt: r.created_at as string, seenAt: r.seen_at as string }))
    ]
  });
  await write(supabase, userId, merged);
  return merged;
}

/** Later changes: the browser's lists replace the account's. */
export async function pushSaved(next: Saved) {
  const auth = await signedIn();
  if (!auth) return;
  await write(auth.supabase, auth.userId, clean(next));
}

export async function setSearchAlerts(id: string, on: boolean) {
  const auth = await signedIn();
  if (!auth || !UUID.test(id)) return;
  await auth.supabase.from("buyer_searches").update({ alerts: !!on }).eq("id", id);
  revalidatePath("/account");
}
