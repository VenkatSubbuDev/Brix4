import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, TextInput, View } from "react-native";
import { useKeyboardHeight } from "../../components/FormScroll";
import { Avatar, Button, Centered, ErrorText, colors, styles } from "../../components/ui";
import { formatDateTime } from "../../lib/shared";
import { useSession } from "../../lib/session";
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
          <ToolHeader title="Messages" sub="Buyers who message you from brix4.com. Each chat is linked to the buyer's lead." />
          <ErrorText message={error} />
          {chats && chats.length === 0 ? (
            <Text style={styles.muted}>No messages yet. Signed-in buyers can message you from any of your listings on brix4.com.</Text>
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
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  async function send() {
    if (!text.trim()) return;
    setSending(true);
    setError(null);
    try {
      await sendChatMessage(id, text);
      setText("");
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
    setSending(false);
  }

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
      <View style={{ flexDirection: "row", gap: 8, padding: 10, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={asBuyer ? "Write a message" : "Write a reply"}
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
