import { createClient } from "@/lib/supabase/server";

// Buyer–agency chat. RLS lets the buyer and the agency (owners, managers, the lead's agent) read a conversation.

export type Conversation = {
  id: string;
  org_id: string;
  property_id: string | null;
  buyer_id: string;
  lead_id: string | null;
  title: string;
  buyer_name: string;
  last_message_at: string;
  buyer_read_at: string;
  agency_read_at: string | null;
  organizations: { name: string } | null;
};
export type Message = { id: string; from_buyer: boolean; body: string; created_at: string };

const COLUMNS = "id, org_id, property_id, buyer_id, lead_id, title, buyer_name, last_message_at, buyer_read_at, agency_read_at, organizations(name)";

export async function getConversation(id: string) {
  const supabase = await createClient();
  const [{ data: conv }, { data: messages }] = await Promise.all([
    supabase.from("conversations").select(COLUMNS).eq("id", id).maybeSingle(),
    supabase.from("messages").select("id, from_buyer, body, created_at").eq("conversation_id", id).order("created_at").limit(500)
  ]);
  return conv ? { conversation: conv as unknown as Conversation, messages: (messages ?? []) as Message[] } : null;
}

/** The buyer's chats (brix4.com account). */
export async function buyerConversations(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("conversations").select(COLUMNS).eq("buyer_id", userId).order("last_message_at", { ascending: false }).limit(100);
  return (data ?? []) as unknown as Conversation[];
}

/** An agency's chats the user can see. */
export async function orgConversations(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("conversations").select(COLUMNS).eq("org_id", orgId).order("last_message_at", { ascending: false }).limit(200);
  return (data ?? []) as unknown as Conversation[];
}

export const unreadForBuyer = (c: Conversation) => c.last_message_at > c.buyer_read_at;
export const unreadForAgency = (c: Conversation) => !c.agency_read_at || c.last_message_at > c.agency_read_at;
