import { useCallback, useEffect, useMemo, useState } from "react";
import { useKeyboardAwareList } from "../components/FormScroll";
import { Alert, FlatList, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { RowSkeleton } from "../components/Skeleton";
import { Button, ErrorText, Icon, colors, styles } from "../components/ui";
import { DEAL_STATUSES, commission, dealStatusLabel, formatDate, formatINR, parseIndianAmount } from "../lib/shared";
import { useSession } from "../lib/session";
import { useBackHandler } from "../lib/useBack";
import { openCrm } from "../lib/web";
import { listDeals, summarizeDeals, updateDeal, type Deal } from "../lib/work";

const PAYMENT: Record<Deal["payment_status"], { label: string; color: string }> = {
  pending: { label: "Not paid", color: "#b45309" },
  partial: { label: "Part paid", color: "#0369a1" },
  received: { label: "Paid", color: "#047857" }
};

/** Deals: tokens, agreements and the commission still to collect. Same data as the web page. */
export function DealsScreen({ openLead }: { openLead: (id: string) => void }) {
  const { org } = useSession();
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  useBackHandler(() => {
    setOpen(null);
    return true;
  }, open !== null);
  const { onFocusChange: _reveal, ...keyboardList } = useKeyboardAwareList<Deal>();

  const load = useCallback(async () => {
    if (!org) return;
    setError(null);
    try {
      setDeals(await listDeals(org.orgId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [org]);

  useEffect(() => {
    load();
  }, [load]);

  const { fy, total } = useMemo(() => {
    const now = new Date();
    const yearStart = new Date(now.getFullYear(), now.getMonth() >= 3 ? 3 : -9, 1); // Indian financial year, from 1 April
    const all = deals ?? [];
    return { fy: summarizeDeals(all.filter((d) => new Date(d.token_date ?? d.created_at) >= yearStart)), total: summarizeDeals(all) };
  }, [deals]);
  const shown = (deals ?? []).filter((d) => !stage || d.status === stage);

  const header = (
    <View style={{ gap: 12, paddingBottom: 8 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16 }}>
        {[
          ["Deals this year", String(fy.count)],
          ["Value this year", formatINR(fy.value)],
          ["Your commission this year", formatINR(fy.earned)],
          ["Commission still due", formatINR(total.due)]
        ].map(([k, v]) => (
          <View key={k} style={{ flexBasis: "47%", flexGrow: 1, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 12 }}>
            <Text style={[styles.muted, { fontSize: 12 }]}>{k}</Text>
            <Text style={{ fontSize: 18, fontWeight: "700", color: colors.foreground, marginTop: 2 }}>{v}</Text>
          </View>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
        {[{ value: null, label: "All" }, ...DEAL_STATUSES].map((s) => {
          const on = stage === s.value;
          return (
            <Pressable
              key={s.label}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => setStage(s.value)}
              style={[styles.chip, on && { backgroundColor: colors.brand, borderColor: colors.brand }]}
            >
              <Text style={[styles.chipText, on && { color: "#fff" }]}>{s.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <View style={styles.screen}>
      <View style={{ paddingHorizontal: 16, paddingBottom: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.h1}>Deals</Text>
          <Text style={styles.muted}>Tokens, agreements and commission to collect.</Text>
        </View>
        <Pressable onPress={() => openCrm("deals/new")} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 4, padding: 8 }}>
          <Icon name="add-circle" size={22} color={colors.brand} />
          <Text style={{ color: colors.brand, fontWeight: "600" }}>Record</Text>
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <ErrorText message={error} />
      </View>
      {!deals && !error ? (
        <RowSkeleton count={5} />
      ) : (
        <FlatList
          {...keyboardList}
          data={shown}
          keyExtractor={(d) => d.id}
          ListHeaderComponent={header}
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
            <Text style={[styles.muted, { padding: 24, textAlign: "center" }]}>
              No deals yet. When a buyer pays the token, tap Record to add it.
            </Text>
          }
          renderItem={({ item: d }) => {
            const c = commission(d);
            const pay = PAYMENT[d.payment_status];
            return (
              <View style={{ padding: 16, gap: 6, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                  <Pressable onPress={() => d.leads && openLead(d.leads.id)} disabled={!d.leads} style={{ flexShrink: 1 }}>
                    <Text style={{ fontWeight: "700", color: d.leads ? colors.brand : colors.foreground }}>{d.leads?.full_name ?? "Buyer not in Brix4"}</Text>
                  </Pressable>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: pay.color }}>{pay.label}</Text>
                </View>
                {d.properties ? <Text style={styles.muted}>{d.properties.title}</Text> : null}
                <Text style={{ color: colors.foreground }}>
                  {dealStatusLabel(d.status)} · Value {formatINR(d.deal_value)} · Yours {formatINR(c.ours)}
                </Text>
                <Text style={[styles.muted, { fontSize: 12 }]}>
                  Token {formatDate(d.token_date)} · Received {formatINR(d.commission_received)}
                  {d.co_broker_name ? ` · Co-broker ${d.co_broker_name}` : ""}
                </Text>
                {open === d.id ? (
                  <Update
                    deal={d}
                    orgId={org!.orgId}
                    onDone={() => {
                      setOpen(null);
                      load();
                    }}
                  />
                ) : (
                  <Button title="Update stage or payment" icon="create-outline" variant="secondary" onPress={() => setOpen(d.id)} />
                )}
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

function Update({ deal, orgId, onDone }: { deal: Deal; orgId: string; onDone: () => void }) {
  const [status, setStatus] = useState(deal.status);
  const [received, setReceived] = useState(deal.commission_received ? String(deal.commission_received) : "");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const amount = !received.trim() || /^0+$/.test(received.trim()) ? 0 : parseIndianAmount(received);
    if (amount == null) {
      Alert.alert("Check the amount", "Type it like 50000, 50k or 1.5 L.");
      return;
    }
    setBusy(true);
    try {
      await updateDeal(orgId, deal, { status, commission_received: amount });
      onDone();
    } catch (e) {
      Alert.alert("Couldn't save", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 8, marginTop: 4 }}>
      <Text style={styles.label}>Stage</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {DEAL_STATUSES.map((s) => {
          const on = s.value === status;
          return (
            <Pressable
              key={s.value}
              onPress={() => setStatus(s.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.chip, on && { backgroundColor: colors.brand, borderColor: colors.brand }]}
            >
              <Text style={[styles.chipText, on && { color: "#fff" }]}>{s.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.label}>Commission received so far</Text>
      <TextInput
        value={received}
        onChangeText={setReceived}
        placeholder="e.g. 50000 or 1.5 L"
        placeholderTextColor={colors.muted}
        keyboardType="default"
        style={styles.input}
      />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button title="Cancel" variant="secondary" disabled={busy} onPress={onDone} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title={busy ? "Saving…" : "Save"} disabled={busy} onPress={save} />
        </View>
      </View>
    </View>
  );
}
