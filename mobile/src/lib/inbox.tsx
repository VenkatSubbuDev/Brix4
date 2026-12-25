// What is waiting for the signed-in person: unread notifications (the bell) and, for agents, which leads have a chat.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import type { AppMode } from "./mode";
import { onPush } from "./push";
import { linkSide } from "./push-target";
import { useSession } from "./session";
import { supabase } from "./supabase";
import { orgConversations, unreadForAgency } from "./tools";

export type Notice = { id: string; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };
export type LeadChat = { id: string; unread: boolean };
type Person = { id: string; full_name: string };

type Inbox = {
  unread: number;
  /** The latest chat of each lead that has one. */
  chats: Map<string, LeadChat>;
  refresh: () => void;
  openInbox: () => void;
  openChat: (lead: Person) => void;
};

const nothing = () => {};
const InboxContext = createContext<Inbox>({ unread: 0, chats: new Map(), refresh: nothing, openInbox: nothing, openChat: nothing });
export const useInbox = () => useContext(InboxContext);

/** One account can be a buyer and an agent; each side of the app shows its own notifications. */
export async function getNotices(side: AppMode, unreadOnly = false): Promise<Notice[]> {
  let query = supabase.from("notifications").select("id, kind, title, body, link, read_at, created_at").order("created_at", { ascending: false }).limit(100);
  if (unreadOnly) query = query.is("read_at", null);
  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as Notice[]).filter((n) => linkSide(n.link) === side);
}

export async function markRead(ids: string[]) {
  if (!ids.length) return;
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids);
  if (error) throw error;
}

export function InboxProvider({
  side,
  openInbox,
  openChat,
  children
}: {
  side: AppMode;
  openInbox: () => void;
  /** Agents only: opens the lead's chat; `chatId` is empty when there is none yet. */
  openChat?: (lead: Person, chatId?: string) => void;
  children: ReactNode;
}) {
  const { session, org } = useSession();
  const userId = session?.user.id;
  const orgId = side === "agent" ? org?.orgId : undefined;
  const [unread, setUnread] = useState(0);
  const [chats, setChats] = useState<Map<string, LeadChat>>(new Map());

  const refresh = useCallback(() => {
    if (!userId) {
      setUnread(0);
      return;
    }
    getNotices(side, true)
      .then((n) => setUnread(n.length))
      .catch(nothing);
    if (orgId)
      orgConversations(orgId)
        .then((list) => {
          const map = new Map<string, LeadChat>();
          for (const c of list) {
            if (!c.lead_id) continue;
            const seen = map.get(c.lead_id); // newest first; an older unread chat still marks the lead
            if (!seen) map.set(c.lead_id, { id: c.id, unread: unreadForAgency(c) });
            else if (!seen.unread && unreadForAgency(c)) map.set(c.lead_id, { id: c.id, unread: true });
          }
          setChats(map);
        })
        .catch(nothing);
  }, [userId, orgId, side]);

  useEffect(() => {
    setChats(new Map());
    refresh();
    const timer = setInterval(() => AppState.currentState === "active" && refresh(), 60000);
    const app = AppState.addEventListener("change", (s) => s === "active" && refresh());
    const stop = onPush(refresh);
    return () => {
      clearInterval(timer);
      app.remove();
      stop();
    };
  }, [refresh]);

  const value = useMemo(
    () => ({ unread, chats, refresh, openInbox, openChat: (lead: Person) => openChat?.(lead, chats.get(lead.id)?.id) }),
    [unread, chats, refresh, openInbox, openChat]
  );
  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>;
}
