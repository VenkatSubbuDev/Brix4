"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type ChatState = { ok?: boolean; error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const get = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
};

/** Buyer starts a chat from a listing (signed in). Creates the agency's lead the first time. */
export async function startChat(propertyId: string, _prev: ChatState, fd: FormData): Promise<ChatState> {
  if (!UUID.test(propertyId)) return { error: "Listing not found." };
  const body = get(fd, "body");
  if (!body) return { error: "Write a message." };
  if (get(fd, "phone").replace(/\D/g, "").length < 10) return { error: "Enter a 10-digit mobile number." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_chat", {
    p_property_id: propertyId,
    p_name: get(fd, "name"),
    p_phone: get(fd, "phone"),
    p_body: body.slice(0, 2000)
  });
  if (error) return { error: error.code === "42501" ? "Sign in to chat." : error.message };
  redirect(`/account/messages/${data}`);
}

/** A reply from either side. The database decides whether the sender is the buyer or the agency. */
export async function sendMessage(conversationId: string, _prev: ChatState, fd: FormData): Promise<ChatState> {
  if (!UUID.test(conversationId)) return { error: "Conversation not found." };
  const body = get(fd, "body");
  if (!body) return { error: "Write a message." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_chat_message", { p_conversation: conversationId, p_body: body.slice(0, 2000) });
  return error ? { error: error.message } : { ok: true };
}

export async function markRead(conversationId: string) {
  if (!UUID.test(conversationId)) return;
  const supabase = await createClient();
  await supabase.rpc("mark_conversation_read", { p_conversation: conversationId });
}
