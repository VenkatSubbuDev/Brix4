import { useCallback, useEffect, useState } from "react";
import { openCrm, openWeb } from "../lib/web";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { NotificationBell } from "../components/NotificationBell";
import { Avatar, ErrorText, Icon, LeadRow, colors, styles, type IconName } from "../components/ui";
import { RowSkeleton, StatsSkeleton } from "../components/Skeleton";
import { getDashboardStats, getFollowUps, getOrgProfile, getProfileCard, siteUrl as agencySiteUrl } from "../lib/data";
import { formatDate } from "../lib/shared";
import { useSession } from "../lib/session";
import type { DashboardStats } from "../lib/types";
import type { Bucket } from "./FollowUpsScreen";
import type { ToolName } from "../App";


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
  openFollowUps,
  openVisits,
  openDeals,
  openTool,
  openAccount,
  refreshKey
}: {
  openLead: (id: string) => void;
  addLead: () => void;
  addProperty: () => void;
  goTo: (tab: "leads" | "properties") => void;
  openFollowUps: (bucket: Bucket | null) => void;
  openVisits: () => void;
  openDeals: () => void;
  openTool: (name: ToolName) => void;
  openAccount: () => void;
  refreshKey: number;
}) {
  const { org, session, canSeeAllLeads } = useSession();
  const [data, setData] = useState<FollowUps | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [siteUrl, setSiteUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!org || !session) return;
    setError(null);
    const only = canSeeAllLeads ? undefined : session.user.id;
    try {
      const [f, s, n] = await Promise.all([
        getFollowUps(org.orgId, only),
        getDashboardStats(org.orgId, only),
        getProfileCard(session.user.id)
      ]);
      setData(f);
      setStats(s);
      setName(n.name);
      setAvatarUrl(n.avatarUrl);
      getOrgProfile(org.orgId)
        .then((p) => setSiteUrl(p?.slug ? agencySiteUrl(p.slug) : null))
        .catch(() => {});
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
  const first = (name ?? "").split(" ")[0];
  const next = data ? (data.overdue[0] ?? data.today[0] ?? data.uncalled[0] ?? null) : null;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingBottom: 24, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <View style={{ backgroundColor: colors.brand, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 48, gap: 2 }}>
        <View style={{ position: "absolute", right: 16, top: 18, flexDirection: "row", gap: 12, zIndex: 1 }}>
          <NotificationBell light />
          <Pressable onPress={openAccount} accessibilityRole="button" accessibilityLabel="Your account">
            <Avatar name={name} url={avatarUrl} size={40} tone="dark" />
          </Pressable>
        </View>
        <Text style={{ color: "rgba(255,255,255,0.75)", fontSize: 13 }}>{formatDate(new Date())}</Text>
        <Text style={{ color: "#fff", fontSize: 24, fontWeight: "700", marginRight: 104 }}>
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
        <MiniStat label="Calls today" value={dueNow} icon="call-outline" alert={!!data?.overdue.length} onPress={() => openFollowUps(null)} />
        <MiniStat label="Open leads" value={stats?.openLeads ?? 0} icon="people-outline" onPress={() => goTo("leads")} />
        <MiniStat label="Listings" value={stats?.activeListings ?? 0} icon="business-outline" onPress={() => goTo("properties")} />
        <MiniStat label="Won this month" value={stats?.wonThisMonth ?? 0} icon="trophy-outline" />
      </ScrollView>

      {error ? (
        <View style={{ paddingHorizontal: 16 }}>
          <ErrorText message={error} />
        </View>
      ) : null}

      {data ? (
        <View style={{ paddingHorizontal: 16 }}>
          <View style={[styles.card, { gap: 12 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={styles.label}>Today's calls</Text>
              <Pressable onPress={() => openFollowUps(null)} hitSlop={8}>
                <Text style={{ color: colors.brand, fontWeight: "600" }}>Open list</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <CallCount label="Overdue" value={data.overdue.length} danger onPress={() => openFollowUps("overdue")} />
              <CallCount label="Due today" value={data.today.length} onPress={() => openFollowUps("today")} />
              <CallCount label="Not called" value={data.uncalled.length} onPress={() => openFollowUps("uncalled")} />
            </View>
            {next ? (
              <View style={{ marginHorizontal: -14, marginBottom: -14, borderTopWidth: 1, borderTopColor: colors.border }}>
                <Text style={[styles.rowSub, { paddingHorizontal: 14, paddingTop: 10 }]}>Next call</Text>
                <LeadRow lead={next} overdue={data.overdue.includes(next)} onPress={() => openLead(next.id)} />
              </View>
            ) : null}
          </View>
        </View>
      ) : !error ? (
        <RowSkeleton count={2} />
      ) : null}

      <ToolGrid
        title="Quick actions"
        tools={[
          { icon: "person-add", label: "Add lead", onPress: addLead },
          { icon: "add-circle", label: "Add listing", onPress: addProperty },
          { icon: "alarm", label: "Follow-ups", onPress: () => openFollowUps(null) },
          { icon: "people", label: "Leads", onPress: () => goTo("leads") },
          { icon: "business", label: "Listings", onPress: () => goTo("properties") },
          { icon: "logo-whatsapp", label: "Share listings", onPress: () => goTo("properties") },
          { icon: "globe", label: "My website", onPress: () => (siteUrl ? openWeb(siteUrl) : openCrm("settings")) },
          { icon: "home", label: "Brix4 portal", onPress: () => openWeb("https://brix4.com") }
        ]}
      />
      <ToolGrid
        title="Work"
        tools={[
          { icon: "calendar", label: "Site visits", onPress: openVisits },
          { icon: "cash", label: "Deals", onPress: openDeals }
        ]}
      />
      <ToolGrid
        title="More tools"
        tools={[
          { icon: "key", label: "Rentals", onPress: () => openTool("rentals") },
          { icon: "megaphone", label: "Campaigns", onPress: () => openTool("campaigns") },
          { icon: "chatbubbles", label: "Messages", onPress: () => openTool("messages") },
          { icon: "bar-chart", label: "Reports", onPress: () => openTool("reports") },
          ...(canSeeAllLeads ? [{ icon: "people-circle" as const, label: "Team", onPress: () => openTool("team") }] : []),
          { icon: "settings", label: "Settings", onPress: () => openTool("settings") }
        ]}
      />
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

type Tool = { icon: IconName; label: string; onPress: () => void };

/** Four round icons per row, like the shortcut grids in broker apps. */
function ToolGrid({ title, hint, tools }: { title: string; hint?: string; tools: Tool[] }) {
  return (
    <View style={{ paddingHorizontal: 16, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        <Text style={styles.label}>{title}</Text>
        {hint ? <Text style={[styles.rowSub, { fontSize: 12 }]}>{hint}</Text> : null}
      </View>
      <View style={[styles.card, { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 4, paddingVertical: 12, gap: 0, rowGap: 14 }]}>
        {tools.map((t) => (
          <Pressable
            key={t.label}
            accessibilityRole="button"
            onPress={t.onPress}
            style={({ pressed }) => [{ width: "25%", alignItems: "center", gap: 6 }, pressed && { opacity: 0.6 }]}
          >
            <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" }}>
              <Icon name={t.icon} size={21} color={t.icon === "logo-whatsapp" ? colors.whatsapp : colors.brand} />
            </View>
            <Text style={{ fontSize: 11.5, fontWeight: "600", color: colors.foreground, textAlign: "center" }} numberOfLines={2}>
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function CallCount({ label, value, danger, onPress }: { label: string; value: number; danger?: boolean; onPress: () => void }) {
  const tone = danger && value ? colors.danger : colors.foreground;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        { flex: 1, borderRadius: 12, paddingVertical: 10, alignItems: "center", backgroundColor: danger && value ? "rgba(225,29,72,0.08)" : colors.surfaceMuted },
        pressed && { opacity: 0.8 }
      ]}
    >
      <Text style={{ fontSize: 20, fontWeight: "700", color: tone }}>{value}</Text>
      <Text style={{ fontSize: 12, color: danger && value ? colors.danger : colors.muted }}>{label}</Text>
    </Pressable>
  );
}
