import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { FlatList, Pressable, RefreshControl, Text, TextInput, View } from "react-native";
import { useKeyboardHeight } from "../../components/FormScroll";
import { Avatar, Button, Centered, ErrorText, colors, styles } from "../../components/ui";
import { formatDateTime } from "../../lib/shared";
import { useSession } from "../../lib/session";
import { useInbox } from "../../lib/inbox";
import { getChat, orgConversations, sendChatMessage, unreadForAgency, type ChatMessage, type Conversation } from "../../lib/tools";
import { ToolHeader } from "./common";

/** Buyers who message the agency from brix4.com (web: /dashboard/messages). */
export function MessagesScreen({ openChat }: { openChat: (id: string) => void }) {
  const { org } = useSession();
  const [chats, setChats] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    if (!org) return;
    try {
      setChats(await orgConversations(org.orgId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [org]);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <FlatList
      style={styles.screen}
      data={chats ?? []}
      keyExtractor={(c) => c.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      ListHeaderComponent={
        <View style={{ padding: 16, gap: 8 }}>
          <ToolHeader title="Messages" sub="Your chats with Brix4 customers. Each chat is linked to the customer's lead." />
          <ErrorText message={error} />
          {chats && chats.length === 0 ? (
            <Text style={styles.muted}>No messages yet. Buyers can message you from any of your listings, and you can message a lead who came from Brix4 with the Chat button.</Text>
          ) : null}
        </View>
      }
      renderItem={({ item: c }) => {
        const unread = unreadForAgency(c);
        return (
          <Pressable onPress={() => openChat(c.id)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
            <Avatar name={c.buyer_name} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.rowTitle, unread && { fontWeight: "800" }]} numberOfLines={1}>
                {c.buyer_name}
              </Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                {c.title}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              <Text style={[styles.rowSub, { fontSize: 11 }]}>{formatDateTime(c.last_message_at)}</Text>
              {unread ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} accessibilityLabel="Unread" /> : null}
            </View>
          </Pressable>
        );
      }}
    />
  );
}

/** One chat, for the agency (with openLead) or for the home seeker (with openListing). The database decides who the sender is. */
export function ChatScreen({ id, openLead, openListing }: { id: string; openLead?: (id: string) => void; openListing?: (id: string) => void }) {
  const asBuyer = !openLead;
  const [chat, setChat] = useState<{ conversation: Conversation; messages: ChatMessage[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { refresh } = useInbox();
  const list = useRef<FlatList<ChatMessage>>(null);
  const keyboard = useKeyboardHeight();

  const load = useCallback(async () => {
    try {
      setChat(await getChat(id));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);
  useEffect(() => {
    load();
    const t = setInterval(load, 15000); // light refresh while the chat is open
    return () => clearInterval(t);
  }, [load]);

  // Reading a chat clears its notifications, so the bell's number changes too.
  const latest = chat?.messages.at(-1)?.id;
  useEffect(() => {
    if (!latest) return;
    const t = setTimeout(refresh, 1000);
    return () => clearTimeout(t);
  }, [latest, refresh]);

  if (!chat) return <Centered>{error ? <ErrorText message={error} /> : <Text style={styles.muted}>Loading…</Text>}</Centered>;
  const c = chat.conversation;
  return (
    <View style={[styles.screen, { paddingBottom: keyboard }]}>
      <View style={{ paddingHorizontal: 16, paddingBottom: 8, gap: 2 }}>
        <Text style={styles.h1}>{asBuyer ? (c.organizations?.name ?? "Agent") : c.buyer_name}</Text>
        <Text style={styles.muted}>{c.title}</Text>
        {asBuyer && c.property_id && openListing ? (
          <Pressable onPress={() => openListing(c.property_id!)} accessibilityRole="link">
            <Text style={{ color: colors.brand, fontWeight: "600" }}>Open the listing</Text>
          </Pressable>
        ) : null}
        {openLead && c.lead_id ? (
          <Pressable onPress={() => openLead(c.lead_id!)} accessibilityRole="link">
            <Text style={{ color: colors.brand, fontWeight: "600" }}>Open the lead</Text>
          </Pressable>
        ) : null}
      </View>
      <FlatList
        ref={list}
        style={{ flex: 1, borderTopWidth: 1, borderTopColor: colors.border }}
        contentContainerStyle={{ padding: 12, gap: 8 }}
        data={chat.messages}
        keyExtractor={(m) => m.id}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        renderItem={({ item: m }) => {
          const theirs = m.from_buyer !== asBuyer;
          return (
          <View
            style={{
              alignSelf: theirs ? "flex-start" : "flex-end",
              maxWidth: "82%",
              backgroundColor: theirs ? colors.surface : colors.brand,
              borderWidth: theirs ? 1 : 0,
              borderColor: colors.border,
              borderRadius: 14,
              paddingHorizontal: 12,
              paddingVertical: 8,
              gap: 2
            }}
          >
            <Text style={{ color: theirs ? colors.foreground : "#fff", fontSize: 15 }}>{m.body}</Text>
            <Text style={{ color: theirs ? colors.muted : "rgba(255,255,255,0.75)", fontSize: 11 }}>{formatDateTime(m.created_at)}</Text>
          </View>
          );
        }}
      />
      <ErrorText message={error} />
      <Composer
        placeholder={asBuyer ? "Write a message" : "Write a reply"}
        onSend={async (body) => {
          await sendChatMessage(id, body);
          await load();
        }}
      />
    </View>
  );
}

function Composer({ placeholder, onSend }: { placeholder: string; onSend: (body: string) => Promise<void> }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!text.trim()) return;
    setSending(true);
    setError(null);
    try {
      await onSend(text.trim().slice(0, 2000));
      setText("");
    } catch (e) {
      setError((e as Error).message || "Couldn't send. Try again.");
    }
    setSending(false);
  }

  return (
    <View style={{ gap: 6, padding: 10, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface }}>
      <ErrorText message={error} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          multiline
          accessibilityLabel="Message"
          style={[styles.input, { flex: 1, maxHeight: 120 }]}
        />
        <View style={{ justifyContent: "flex-end" }}>
          <Button title="Send" icon="send" onPress={send} loading={sending} disabled={!text.trim()} />
        </View>
      </View>
    </View>
  );
}

/**
 * The Chat button before there is a chat: goes straight to an existing one, otherwise the first message creates it.
 * `find` returns the chat's id, or whether a message can be sent at all.
 */
export function NewChatScreen({
  title,
  hint,
  unreachable,
  find,
  send,
  onStarted
}: {
  title: string;
  hint: string;
  /** Shown when a message can't reach this person. */
  unreachable?: ReactNode;
  find: () => Promise<{ id: string | null; canMessage: boolean }>;
  send: (body: string) => Promise<string>;
  onStarted: (id: string) => void;
}) {
  const [canMessage, setCanMessage] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const keyboard = useKeyboardHeight();
  const latest = useRef({ find, onStarted });
  useEffect(() => {
    let left = false;
    latest.current
      .find()
      .then((r) => {
        if (left) return;
        if (r.id) latest.current.onStarted(r.id);
        else setCanMessage(r.canMessage);
      })
      .catch(() => !left && setError("Couldn't open the chat. Check your internet and try again."));
    return () => {
      left = true;
    };
  }, []);

  if (canMessage === null) return <Centered>{error ? <ErrorText message={error} /> : <Text style={styles.muted}>Loading…</Text>}</Centered>;
  return (
    <View style={[styles.screen, { paddingBottom: keyboard }]}>
      <View style={{ flex: 1, paddingHorizontal: 16, gap: 10 }}>
        <Text style={styles.h1}>{title}</Text>
        {canMessage ? <Text style={styles.muted}>{hint}</Text> : unreachable}
      </View>
      {canMessage ? <Composer placeholder="Write a message" onSend={async (body) => onStarted(await send(body))} /> : null}
    </View>
  );
}
