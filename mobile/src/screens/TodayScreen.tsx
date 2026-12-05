import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { Centered, ErrorText, LeadRow, SectionTitle, styles } from "../components/ui";
import { getFollowUps } from "../lib/data";
import { formatDate } from "../lib/shared";
import { useSession } from "../lib/session";
import type { LeadListItem } from "../lib/types";

type FollowUps = Awaited<ReturnType<typeof getFollowUps>>;

export function TodayScreen({ openLead }: { openLead: (id: string) => void }) {
  const { org, session, canSeeAllLeads } = useSession();
  const [data, setData] = useState<FollowUps | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!org) return;
    setError(null);
    try {
      setData(await getFollowUps(org.orgId, canSeeAllLeads ? undefined : session?.user.id));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [org, session, canSeeAllLeads]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const section = (title: string, leads: LeadListItem[], overdue?: boolean) =>
    leads.length ? (
      <View key={title}>
        <View style={{ paddingHorizontal: 16 }}>
          <SectionTitle title={title} count={leads.length} tone={overdue ? "danger" : undefined} />
        </View>
        <View style={{ marginTop: 8 }}>
          {leads.map((l) => (
            <LeadRow key={l.id} lead={l} overdue={overdue} onPress={() => openLead(l.id)} />
          ))}
        </View>
      </View>
    ) : null;

  const empty = data && !data.overdue.length && !data.today.length && !data.upcoming.length && !data.uncalled.length;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingVertical: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <View style={{ paddingHorizontal: 16 }}>
        <Text style={styles.h1}>Today</Text>
        <Text style={styles.muted}>{formatDate(new Date())}</Text>
        <ErrorText message={error} />
      </View>
      {!data && !error ? <Text style={[styles.muted, { paddingHorizontal: 16 }]}>Loading…</Text> : null}
      {data ? (
        <>
          {section("Overdue", data.overdue, true)}
          {section("Due today", data.today)}
          {section("New leads not called yet", data.uncalled)}
          {section("Next 7 days", data.upcoming)}
        </>
      ) : null}
      {empty ? (
        <Centered>
          <Text style={styles.muted}>No follow-ups due. Add a lead, or set a follow-up date on one.</Text>
        </Centered>
      ) : null}
    </ScrollView>
  );
}
