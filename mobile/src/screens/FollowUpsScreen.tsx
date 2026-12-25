import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { NotificationBell } from "../components/NotificationBell";
import { RowSkeleton } from "../components/Skeleton";
import { ErrorText, Icon, LeadRow, colors, styles } from "../components/ui";
import { getFollowUps } from "../lib/data";
import { useSession } from "../lib/session";

type FollowUps = Awaited<ReturnType<typeof getFollowUps>>;
export type Bucket = "overdue" | "today" | "uncalled" | "upcoming";

/** The calls to make: Overdue, Due today, Not called yet and Next 7 days, one list at a time. */
export function FollowUpsScreen({
  openLead,
  refreshKey,
  initialBucket
}: {
  openLead: (id: string) => void;
  refreshKey: number;
  initialBucket?: Bucket | null;
}) {
  const { org, session, canSeeAllLeads } = useSession();
  const [data, setData] = useState<FollowUps | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [bucket, setBucket] = useState<Bucket | null>(initialBucket ?? null);

  useEffect(() => {
    if (initialBucket) setBucket(initialBucket);
  }, [initialBucket]);

  const load = useCallback(async () => {
    if (!org || !session) return;
    setError(null);
    try {
      setData(await getFollowUps(org.orgId, canSeeAllLeads ? undefined : session.user.id));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [org, session, canSeeAllLeads]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const buckets: { key: Bucket; label: string; leads: FollowUps["overdue"]; danger: boolean }[] = data
    ? [
        { key: "overdue", label: "Overdue", leads: data.overdue, danger: true },
        { key: "today", label: "Due today", leads: data.today, danger: false },
        { key: "uncalled", label: "Not called yet", leads: data.uncalled, danger: false },
        { key: "upcoming", label: "Next 7 days", leads: data.upcoming, danger: false }
      ]
    : [];
  const active = buckets.find((b) => b.key === bucket) ?? buckets.find((b) => b.leads.length) ?? buckets[0];

  return (
    <View style={styles.screen}>
      <View style={{ padding: 16, paddingBottom: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={styles.h1}>Follow-ups</Text>
        <NotificationBell />
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 12 }}>
          {buckets.map((b) => {
            const on = active?.key === b.key;
            const tone = b.danger ? colors.danger : colors.brand;
            return (
              <Pressable
                key={b.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setBucket(b.key)}
                style={[styles.chip, { flexDirection: "row", gap: 6, alignItems: "center" }, on && { backgroundColor: tone, borderColor: tone }]}
              >
                <Text style={[styles.chipText, on ? { color: "#fff" } : b.danger && { color: colors.danger }]}>{b.label}</Text>
                <Text style={[styles.chipText, { fontWeight: "700" }, on && { color: "#fff" }]}>{b.leads.length}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <ErrorText message={error} />
      </View>
      {!data && !error ? (
        <RowSkeleton count={6} />
      ) : (
        <FlatList
          data={active?.leads ?? []}
          keyExtractor={(l) => l.id}
          style={{ borderTopWidth: 1, borderTopColor: colors.border }}
          renderItem={({ item }) => <LeadRow lead={item} overdue={active?.danger} onPress={() => openLead(item.id)} />}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
            />
          }
          ListEmptyComponent={
            <View style={{ alignItems: "center", gap: 8, padding: 32 }}>
              <Icon name="checkmark-done-circle-outline" size={40} color={colors.muted} />
              <Text style={[styles.muted, { textAlign: "center" }]}>Nothing here. Set a follow-up date on a lead and it shows up here.</Text>
            </View>
          }
        />
      )}
    </View>
  );
}
