import { useCallback, useEffect, useState } from "react";
import { useKeyboardAwareList } from "../components/FormScroll";
import { Alert, FlatList, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { RowSkeleton } from "../components/Skeleton";
import { Button, ErrorText, Icon, colors, styles } from "../components/ui";
import { FEEDBACK, VISIT_TABS, formatDateTime, formatPhone } from "../lib/shared";
import { useSession } from "../lib/session";
import { useBackHandler } from "../lib/useBack";
import { listVisits, updateVisit, type Visit, type VisitTab } from "../lib/work";

const STATUS_LABEL: Record<Visit["status"], string> = { scheduled: "Scheduled", completed: "Done", cancelled: "Cancelled", no_show: "No-show" };

/** Site visits: upcoming, the ones waiting for the buyer's reaction, and done. Same data as the web page. */
export function VisitsScreen({ openLead, openProperty }: { openLead: (id: string) => void; openProperty: (id: string) => void }) {
  const { org } = useSession();
  const [tab, setTab] = useState<VisitTab>("upcoming");
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  useBackHandler(() => {
    setOpen(null);
    return true;
  }, open !== null);
  const { onFocusChange: _reveal, ...keyboardList } = useKeyboardAwareList<Visit>();

  const load = useCallback(async () => {
    if (!org) return;
    setError(null);
    try {
      setVisits(await listVisits(org.orgId, tab));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [org, tab]);

  useEffect(() => {
    setVisits(null);
    load();
  }, [load]);

  const now = Date.now();
  return (
    <View style={styles.screen}>
      <View style={{ paddingHorizontal: 16, paddingBottom: 6, gap: 4 }}>
        <Text style={styles.h1}>Site visits</Text>
        <Text style={styles.muted}>Schedule a visit from a lead's page. After it, note how the buyer felt.</Text>
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingVertical: 10 }}>
          {VISIT_TABS.map((t) => {
            const on = t.value === tab;
            return (
              <Pressable
                key={t.value}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setTab(t.value)}
                style={[styles.chip, on && { backgroundColor: colors.brand, borderColor: colors.brand }]}
              >
                <Text style={[styles.chipText, on && { color: "#fff" }]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <ErrorText message={error} />
      </View>
      {!visits && !error ? (
        <RowSkeleton count={5} />
      ) : (
        <FlatList
          {...keyboardList}
          data={visits ?? []}
          keyExtractor={(v) => v.id}
          style={{ borderTopWidth: 1, borderTopColor: colors.border }}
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
            <View style={{ alignItems: "center", padding: 32, gap: 8 }}>
              <Icon name="calendar-outline" size={32} color={colors.muted} />
              <Text style={[styles.muted, { textAlign: "center" }]}>
                {tab === "feedback" ? "No visits waiting for feedback." : "No visits here yet. Open a lead and tap “Schedule site visit”."}
              </Text>
            </View>
          }
          renderItem={({ item: v }) => {
            const late = v.status === "scheduled" && new Date(v.scheduled_for).getTime() < now;
            return (
              <View style={{ padding: 16, gap: 6, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                  <Text style={{ fontWeight: "700", color: colors.foreground }}>{formatDateTime(v.scheduled_for)}</Text>
                  <Text style={{ fontSize: 12, fontWeight: "600", color: late ? colors.danger : colors.muted }}>
                    {late ? "Needs feedback" : STATUS_LABEL[v.status]}
                  </Text>
                </View>
                {v.leads ? (
                  <Pressable onPress={() => openLead(v.leads!.id)} accessibilityRole="link">
                    <Text style={{ color: colors.brand, fontWeight: "600" }}>
                      {v.leads.full_name}
                      {v.leads.phone ? <Text style={styles.muted}> · {formatPhone(v.leads.phone)}</Text> : null}
                    </Text>
                  </Pressable>
                ) : null}
                {v.properties ? (
                  <Pressable onPress={() => openProperty(v.properties!.id)} accessibilityRole="link" style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
                    <Icon name="location-outline" size={14} color={colors.muted} />
                    <Text style={styles.muted}>
                      {v.properties.title}
                      {v.properties.locality ? ` · ${v.properties.locality}` : ""}
                    </Text>
                  </Pressable>
                ) : null}
                {v.notes ? <Text style={styles.muted}>{v.notes}</Text> : null}
                {v.feedback ? (
                  <Text style={{ color: colors.foreground }}>
                    {FEEDBACK.find((f) => f.value === v.feedback)?.label}
                    {v.feedback_reason ? <Text style={styles.muted}> · {v.feedback_reason}</Text> : null}
                  </Text>
                ) : null}
                {v.status === "scheduled" ? (
                  open === v.id ? (
                    <Outcome
                      visit={v}
                      orgId={org!.orgId}
                      onDone={() => {
                        setOpen(null);
                        load();
                      }}
                    />
                  ) : (
                    <Button title="How did it go?" icon="checkmark-done-outline" variant="secondary" onPress={() => setOpen(v.id)} />
                  )
                ) : null}
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

function Outcome({ visit, orgId, onDone }: { visit: Visit; orgId: string; onDone: () => void }) {
  const [feedback, setFeedback] = useState<Visit["feedback"]>("liked");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async (status: "completed" | "no_show" | "cancelled") => {
    setBusy(true);
    try {
      await updateVisit(orgId, visit.id, status, feedback, reason);
      onDone();
    } catch (e) {
      Alert.alert("Couldn't save", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 8, marginTop: 4 }}>
      <Text style={styles.label}>How did the buyer feel?</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {FEEDBACK.map((f) => {
          const on = f.value === feedback;
          return (
            <Pressable
              key={f.value}
              onPress={() => setFeedback(f.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.chip, on && { backgroundColor: colors.brand, borderColor: colors.brand }]}
            >
              <Text style={[styles.chipText, on && { color: "#fff" }]}>{f.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <TextInput
        value={reason}
        onChangeText={setReason}
        placeholder="Why? (price, location, size…)"
        placeholderTextColor={colors.muted}
        style={styles.input}
      />
      <Button title={busy ? "Saving…" : "Visit done"} icon="checkmark" disabled={busy} onPress={() => save("completed")} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button title="No-show" variant="secondary" disabled={busy} onPress={() => save("no_show")} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Cancelled" variant="secondary" disabled={busy} onPress={() => save("cancelled")} />
        </View>
      </View>
    </View>
  );
}
