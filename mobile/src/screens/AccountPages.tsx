import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, Switch, Text, View } from "react-native";
import { PushSwitch } from "../components/PushSettings";
import { Card, ErrorText, colors, styles } from "../components/ui";
import { useSession } from "../lib/session";
import { getEnquiryEmails, getMyPerformance, setEnquiryEmails, type MyPerformance } from "../lib/tools";
import { Segments, Tile, Tiles, ToolHeader } from "./tools/common";

/** The signed-in person's own numbers, whatever their role. The whole agency's are in Reports and Team. */
export function MyPerformanceScreen() {
  const { org, session } = useSession();
  const userId = session?.user.id;
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const [data, setData] = useState<MyPerformance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    if (!org || !userId) return;
    setError(null);
    try {
      setData(await getMyPerformance(org.orgId, userId, Number(days)));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [org, userId, days]);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <ToolHeader title="My performance" sub={`Your own work at ${org?.orgName ?? "your agency"}.`} />
      <ErrorText message={error} />
      {data ? (
        <>
          <Text style={styles.sectionTitle}>Right now</Text>
          <Tiles>
            <Tile label="Open leads assigned to me" value={data.openLeads} />
            <Tile label="Overdue follow-ups" value={data.overdue} alert={data.overdue > 0} />
            <Tile label="Visits coming up" value={data.visitsAhead} />
          </Tiles>
          <Segments value={days} onChange={setDays} options={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} />
          <Tiles>
            <Tile label="Leads I added" value={data.leadsAdded} />
            <Tile label="Calls (connected)" value={`${data.calls} (${data.connected})`} />
            <Tile label="WhatsApp messages logged" value={data.whatsapps} />
            <Tile label="Visits done" value={data.visitsDone} />
            <Tile label="Leads I marked won" value={data.won} />
            <Tile label="Deals on my leads" value={data.deals} />
          </Tiles>
          <Text style={[styles.rowSub, { fontSize: 12 }]}>Calls and messages count when they are logged on a lead.</Text>
        </>
      ) : error ? null : (
        <ActivityIndicator style={{ marginTop: 24 }} color={colors.brand} />
      )}
    </ScrollView>
  );
}

export function AgentNotificationsScreen() {
  const { session, canSeeAllLeads } = useSession();
  const userId = session?.user.id;
  const [on, setOn] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (userId && canSeeAllLeads) getEnquiryEmails(userId).then(setOn).catch((e: Error) => setError(e.message));
  }, [userId, canSeeAllLeads]);

  async function change(next: boolean) {
    if (!userId) return;
    setOn(next);
    setError(null);
    try {
      await setEnquiryEmails(userId, next);
    } catch {
      setOn(!next);
      setError("Couldn't save that. Try again.");
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ToolHeader title="Notification settings" sub={`Emails go to ${session?.user.email ?? "your account"}.`} />
      <PushSwitch about="New enquiries, site visits, messages, and leads given to you." />
      <ErrorText message={error} />
      {!canSeeAllLeads ? (
        <Text style={styles.muted}>New enquiry emails go to the agency&apos;s owners and managers, so there is nothing to set here for your role.</Text>
      ) : on === null ? (
        error ? null : <ActivityIndicator color={colors.brand} />
      ) : (
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.rowTitle}>New enquiries</Text>
            <Text style={styles.rowSub}>An email when someone enquires about your listings.</Text>
          </View>
          <Switch value={on} onValueChange={change} trackColor={{ true: colors.brand }} accessibilityLabel="Email me about new enquiries" />
        </Card>
      )}
    </ScrollView>
  );
}
