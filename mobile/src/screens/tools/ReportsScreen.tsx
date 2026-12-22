import { useCallback, useEffect, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { Card, ErrorText, colors, styles } from "../../components/ui";
import { LEAD_STATUSES, labelFor } from "../../lib/shared";
import { useSession } from "../../lib/session";
import { getReport, type Report } from "../../lib/tools";
import { Segments, Tile, Tiles, ToolHeader } from "./common";

const PERIODS = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" }
] as const;

/** How leads turn into visits and deals, from your own data. */
export function ReportsScreen() {
  const { org } = useSession();
  const [days, setDays] = useState<"30" | "90" | "365">("30");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    if (!org) return;
    setError(null);
    try {
      setReport(await getReport(org.orgId, Number(days)));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [org, days]);
  useEffect(() => {
    load();
  }, [load]);

  const r = report;
  const max = Math.max(1, ...(r?.bySource.map((s) => s.leads) ?? [1]));
  const stages = LEAD_STATUSES.filter((s) => (r?.byStage[s.value] ?? 0) > 0);
  const stageMax = Math.max(1, ...stages.map((s) => r?.byStage[s.value] ?? 0));

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <ToolHeader title="Reports" sub="How your leads turn into visits and deals." />
      <Segments value={days} onChange={setDays} options={[...PERIODS]} />
      <ErrorText message={error} />
      {r ? (
        <>
          <Tiles>
            <Tile label="New leads" value={r.leadsThisMonth} />
            <Tile label="Won" value={r.wonThisMonth} />
            <Tile label="Visits done / booked" value={`${r.visitsDone} / ${r.visitsBooked}`} />
            <Tile label="Avg days to win" value={r.avgDaysToWin ?? "—"} />
            <Tile label="Qualified (open)" value={r.qualified} />
            <Tile label="Hot leads (score 70+)" value={r.hot} />
          </Tiles>

          <Card>
            <Text style={styles.label}>Pipeline now</Text>
            {stages.length === 0 ? <Text style={styles.muted}>No leads yet.</Text> : null}
            {stages.map((s) => (
              <Bar key={s.value} label={s.label} value={r.byStage[s.value] ?? 0} max={stageMax} tone={s.value === "won" ? "#047857" : s.value === "lost" ? colors.muted : colors.brand} />
            ))}
            <Text style={[styles.rowSub, { fontSize: 12 }]}>Open leads by stage, plus leads won or lost in this period.</Text>
          </Card>

          <Card>
            <Text style={styles.label}>Leads by source</Text>
            {r.bySource.length === 0 ? <Text style={styles.muted}>No new leads in this period.</Text> : null}
            {r.bySource.map((s) => (
              <Bar key={s.source} label={`${labelFor("source", s.source)}${s.won ? ` · ${s.won} won` : ""}`} value={s.leads} max={max} tone={colors.accentStrong} />
            ))}
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}

/** A plain horizontal bar with its number. */
function Bar({ label, value, max, tone }: { label: string; value: number; max: number; tone: string }) {
  return (
    <View style={{ gap: 4 }} accessible accessibilityLabel={`${label}: ${value}`}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ fontSize: 13, color: colors.foreground }}>{label}</Text>
        <Text style={{ fontSize: 13, fontWeight: "700", color: colors.foreground }}>{value}</Text>
      </View>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceMuted, overflow: "hidden" }}>
        <View style={{ width: `${Math.max(4, (value / max) * 100)}%`, height: 8, borderRadius: 4, backgroundColor: tone }} />
      </View>
    </View>
  );
}
