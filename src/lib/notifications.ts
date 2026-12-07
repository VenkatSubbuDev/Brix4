import { createClient } from "@/lib/supabase/server";

export type Notification = { id: string; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

export async function unreadCount() {
  const supabase = await createClient();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return count ?? 0;
}

export async function listNotifications() {
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("id, kind, title, body, link, read_at, created_at").order("created_at", { ascending: false }).limit(100);
  return (data ?? []) as Notification[];
}

/** Links are absolute (emails share them); inside the agent app use the path. */
export function localLink(link: string | null) {
  if (!link) return null;
  return link.startsWith("https://agent.brix4.com/") ? link.slice("https://agent.brix4.com".length) : link;
}

/** On brix4.com: brix4.com links become paths; agent-app links stay absolute. */
export function portalLink(link: string | null) {
  if (!link) return null;
  return link.startsWith("https://brix4.com/") ? link.slice("https://brix4.com".length) : link;
}
