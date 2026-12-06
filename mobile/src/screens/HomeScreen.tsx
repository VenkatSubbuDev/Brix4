import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { Button, ErrorText, Icon, LeadRow, SectionTitle, StatCard, colors, styles } from "../components/ui";
import { RowSkeleton, StatsSkeleton } from "../components/Skeleton";
import { getDashboardStats, getFollowUps, getProfileName } from "../lib/data";
import { formatDate } from "../lib/shared";
import { useSession } from "../lib/session";
import type { DashboardStats, LeadListItem } from "../lib/types";

type FollowUps = Awaited<ReturnType<typeof getFollowUps>>;

function greeting() {
  const hour = new Date(Date.now() + 5.5 * 3600 * 1000).getUTCHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

export function HomeScreen({
  openLead,
  addLead,
  addProperty,
  goTo,
  refreshKey
}: {
  openLead: (id: string) => void;
  addLead: () => void;
  addProperty: () => void;
  goTo: (tab: "leads" | "properties") => void;
  refreshKey: number;
}) {
  const { org, session, canSeeAllLeads } = useSession();
  const [data, setData] = useState<FollowUps | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!org || !session) return;
    setError(null);
    const only = canSeeAllLeads ? undefined : session.user.id;
    try {
      const [f, s, n] = await Promise.all([
        getFollowUps(org.orgId, only),
        getDashboardStats(org.orgId, only),
        getProfileName(session.user.id)
      ]);
      setData(f);
      setStats(s);
      setName(n);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [org, session, canSeeAllLeads]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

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
        <View style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
          {leads.map((l) => (
            <LeadRow key={l.id} lead={l} overdue={overdue} onPress={() => openLead(l.id)} />
          ))}
        </View>
      </View>
    ) : null;

  const dueNow = data ? data.overdue.length + data.today.length : 0;
  const nothingDue = data && !data.overdue.length && !data.today.length && !data.upcoming.length && !data.uncalled.length;
  const first = (name ?? "").split(" ")[0];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingBottom: 24, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <View style={{ backgroundColor: colors.brand, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 56, gap: 2 }}>
        <Text style={{ color: "rgba(255,255,255,0.75)", fontSize: 13 }}>{formatDate(new Date())}</Text>
        <Text style={{ color: "#fff", fontSize: 24, fontWeight: "700" }}>
          {greeting()}
          {first ? `, ${first}` : ""}
        </Text>
        <Text style={{ color: "rgba(255,255,255,0.8)", fontSize: 14 }}>
          {org?.orgName}
          {data ? ` · ${dueNow ? `${dueNow} call${dueNow === 1 ? "" : "s"} to make today` : "nothing due today"}` : ""}
        </Text>
      </View>

      {!stats && !error ? (
        <View style={{ marginTop: -44, paddingHorizontal: 16 }}>
          <StatsSkeleton />
        </View>
      ) : null}
      <View style={{ marginTop: -44, paddingHorizontal: 16, flexDirection: "row", flexWrap: "wrap", gap: 10, display: stats || error ? "flex" : "none" }}>
        <StatCard
          label="Calls due today"
          value={dueNow}
          hint={data?.overdue.length ? `${data.overdue.length} overdue` : "All on time"}
          icon="call-outline"
          alert={!!data?.overdue.length}
        />
        <StatCard
          label="Open leads"
          value={stats?.openLeads ?? 0}
          hint={`${stats?.newThisWeek ?? 0} new this week`}
          icon="people-outline"
          onPress={() => goTo("leads")}
        />
        <StatCard
          label="Active listings"
          value={stats?.activeListings ?? 0}
          hint="Sale and rent"
          icon="business-outline"
          onPress={() => goTo("properties")}
        />
        <StatCard label="Won this month" value={stats?.wonThisMonth ?? 0} hint="Deals closed" icon="trophy-outline" />
      </View>

      <View style={{ paddingHorizontal: 16, flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button title="Add lead" icon="person-add-outline" onPress={addLead} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Add listing" icon="business-outline" variant="secondary" onPress={addProperty} />
        </View>
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <ErrorText message={error} />
      </View>
      {!data && !error ? <RowSkeleton count={5} /> : null}
      {data ? (
        <>
          {section("Overdue", data.overdue, true)}
          {section("Due today", data.today)}
          {section("New leads, not called yet", data.uncalled)}
          {section("Next 7 days", data.upcoming)}
        </>
      ) : null}
      {nothingDue ? (
        <View style={{ alignItems: "center", gap: 8, padding: 24 }}>
          <Icon name="checkmark-done-circle-outline" size={40} color={colors.muted} />
          <Text style={[styles.muted, { textAlign: "center" }]}>No follow-ups due. Add a lead, or set a follow-up date on one.</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}
