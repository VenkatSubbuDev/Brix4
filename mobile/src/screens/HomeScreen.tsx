import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { ErrorText, Icon, LeadRow, SectionTitle, colors, styles, type IconName } from "../components/ui";
import { RowSkeleton, StatsSkeleton } from "../components/Skeleton";
import { getDashboardStats, getFollowUps, getProfileName } from "../lib/data";
import { formatDate } from "../lib/shared";
import { useSession } from "../lib/session";
import type { DashboardStats } from "../lib/types";

const PREVIEW = 5;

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
  const [bucket, setBucket] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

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

  const dueNow = data ? data.overdue.length + data.today.length : 0;
  const nothingDue = data && !data.overdue.length && !data.today.length && !data.upcoming.length && !data.uncalled.length;
  const first = (name ?? "").split(" ")[0];
  const buckets = data
    ? [
        { key: "overdue", label: "Overdue", leads: data.overdue, danger: true },
        { key: "today", label: "Due today", leads: data.today, danger: false },
        { key: "uncalled", label: "Not called yet", leads: data.uncalled, danger: false },
        { key: "upcoming", label: "Next 7 days", leads: data.upcoming, danger: false }
      ].filter((b) => b.leads.length)
    : [];
  const active = buckets.find((b) => b.key === bucket) ?? buckets[0];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingBottom: 24, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <View style={{ backgroundColor: colors.brand, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 48, gap: 2 }}>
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
        <View style={{ marginTop: -36, paddingHorizontal: 16 }}>
          <StatsSkeleton />
        </View>
      ) : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginTop: -36, display: stats || error ? "flex" : "none" }}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
      >
        <MiniStat label="Calls today" value={dueNow} icon="call-outline" alert={!!data?.overdue.length} />
        <MiniStat label="Open leads" value={stats?.openLeads ?? 0} icon="people-outline" onPress={() => goTo("leads")} />
        <MiniStat label="Listings" value={stats?.activeListings ?? 0} icon="business-outline" onPress={() => goTo("properties")} />
        <MiniStat label="Won this month" value={stats?.wonThisMonth ?? 0} icon="trophy-outline" />
      </ScrollView>

      <View style={{ flexDirection: "row", justifyContent: "space-around", paddingHorizontal: 8 }}>
        <QuickAction icon="person-add" label="Add lead" onPress={addLead} />
        <QuickAction icon="add-circle" label="Add listing" onPress={addProperty} />
        <QuickAction icon="people" label="All leads" onPress={() => goTo("leads")} />
        <QuickAction icon="business" label="Listings" onPress={() => goTo("properties")} />
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <ErrorText message={error} />
      </View>
      {!data && !error ? <RowSkeleton count={4} /> : null}
      {data && !nothingDue ? (
        <View style={{ gap: 10 }}>
          <View style={{ paddingHorizontal: 16 }}>
            <SectionTitle title="Follow-ups" />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
            {buckets.map((b) => (
              <Pressable
                key={b.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active?.key === b.key }}
                onPress={() => {
                  setBucket(b.key);
                  setShowAll(false);
                }}
                style={[
                  styles.chip,
                  { flexDirection: "row", gap: 6, alignItems: "center" },
                  active?.key === b.key && { backgroundColor: b.danger ? colors.danger : colors.brand, borderColor: b.danger ? colors.danger : colors.brand }
                ]}
              >
                <Text style={[styles.chipText, active?.key === b.key && { color: "#fff" }, b.danger && active?.key !== b.key && { color: colors.danger }]}>
                  {b.label}
                </Text>
                <Text style={[styles.chipText, { fontWeight: "700" }, active?.key === b.key && { color: "#fff" }]}>{b.leads.length}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {active ? (
            <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
              {(showAll ? active.leads : active.leads.slice(0, PREVIEW)).map((l) => (
                <LeadRow key={l.id} lead={l} overdue={active.danger} onPress={() => openLead(l.id)} />
              ))}
              {active.leads.length > PREVIEW ? (
                <Pressable onPress={() => setShowAll((v) => !v)} style={{ padding: 14, alignItems: "center" }}>
                  <Text style={{ color: colors.brand, fontWeight: "600" }}>
                    {showAll ? "Show less" : `See all ${active.leads.length}`}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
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

function MiniStat({ label, value, icon, alert, onPress }: { label: string; value: number; icon: IconName; alert?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.card, { width: 128, padding: 12, gap: 4 }, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.statIcon}>
        <Icon name={icon} size={16} color={alert ? colors.danger : colors.brand} />
      </View>
      <Text style={{ fontSize: 22, fontWeight: "700", color: alert ? colors.danger : colors.foreground }}>{value}</Text>
      <Text style={{ fontSize: 12, color: colors.muted }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function QuickAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [{ alignItems: "center", gap: 6, width: 78 }, pressed && { opacity: 0.7 }]}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={22} color={colors.brand} />
      </View>
      <Text style={{ fontSize: 12, fontWeight: "600", color: colors.foreground, textAlign: "center" }}>{label}</Text>
    </Pressable>
  );
}
