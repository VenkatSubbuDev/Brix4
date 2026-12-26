import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { RowSkeleton } from "../components/Skeleton";
import { ErrorText, Icon, colors, styles, type IconName } from "../components/ui";
import { getNotices, markRead, useInbox, type Notice } from "../lib/inbox";
import type { AppMode } from "../lib/mode";
import { pushTarget, type PushTarget } from "../lib/push-target";
import { formatDateTime } from "../lib/shared";
import { TextLink, ToolHeader } from "./tools/common";

const ICONS: Record<string, IconName> = {
  enquiry: "person-add-outline",
  visit_booked: "calendar-outline",
  lead_assigned: "people-outline",
  message: "chatbubble-ellipses-outline",
  rental_renewal: "key-outline",
  new_homes: "home-outline",
  listing_check: "business-outline",
  ad: "megaphone-outline"
};

/** The bell's list. Tapping one marks it read and opens the page it is about. */
export function InboxScreen({ side, open, openSettings }: { side: AppMode; open: (t: PushTarget) => void; openSettings: () => void }) {
  const { refresh } = useInbox();
  const [items, setItems] = useState<Notice[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    try {
      setItems(await getNotices(side));
      setError(null);
    } catch {
      setError("Couldn't load your notifications. Pull down to try again.");
    }
  }, [side]);
  useEffect(() => {
    load();
  }, [load]);

  const unread = (items ?? []).filter((n) => !n.read_at).map((n) => n.id);

  async function read(ids: string[]) {
    try {
      await markRead(ids);
      const now = new Date().toISOString();
      setItems((list) => (list ?? []).map((n) => (ids.includes(n.id) ? { ...n, read_at: n.read_at ?? now } : n)));
      refresh();
    } catch {
      setError("Couldn't mark that as read. Try again.");
    }
  }

  function tap(n: Notice) {
    if (!n.read_at) read([n.id]);
    const target = pushTarget(n.link);
    if (target) open(target);
  }

  return (
    <FlatList
      style={styles.screen}
      data={items ?? []}
      keyExtractor={(n) => n.id}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            refresh();
            setRefreshing(false);
          }}
        />
      }
      ListHeaderComponent={
        <View style={{ padding: 16, gap: 10 }}>
          <ToolHeader title="Notifications" />
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            {unread.length ? <TextLink title="Mark all as read" onPress={() => read(unread)} /> : <Text style={styles.muted}>{items?.length ? "All read" : " "}</Text>}
            <TextLink title="Settings" onPress={openSettings} />
          </View>
          <ErrorText message={error} />
        </View>
      }
      renderItem={({ item: n }) => (
        <Pressable
          onPress={() => tap(n)}
          accessibilityRole="button"
          accessibilityLabel={`${n.read_at ? "" : "Unread. "}${n.title}`}
          style={({ pressed }) => [styles.row, { alignItems: "flex-start" }, !n.read_at && { backgroundColor: colors.surfaceMuted }, pressed && { opacity: 0.8 }]}
        >
          <View style={styles.avatar}>
            <Icon name={ICONS[n.kind] ?? "notifications-outline"} color={colors.brand} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.rowTitle, !n.read_at && { fontWeight: "800" }]}>{n.title}</Text>
            {n.body ? <Text style={styles.rowSub} numberOfLines={2}>{n.body}</Text> : null}
            <Text style={[styles.rowSub, { fontSize: 12 }]}>{formatDateTime(n.created_at)}</Text>
          </View>
          {n.read_at ? null : <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 5, backgroundColor: colors.accent }} />}
        </Pressable>
      )}
      ListEmptyComponent={
        items ? (
          <Text style={[styles.muted, { padding: 16 }]}>
            {side === "agent" ? "Nothing yet. New enquiries, messages and site visits show up here." : "Nothing yet. Replies from agents and new homes for your saved searches show up here."}
          </Text>
        ) : error ? undefined : (
          <RowSkeleton />
        )
      }
    />
  );
}
