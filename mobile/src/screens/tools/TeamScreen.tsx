import { useCallback, useEffect, useState } from "react";
import { Alert, RefreshControl, Share, Text, View } from "react-native";
import { FormScroll } from "../../components/FormScroll";
import { Avatar, Button, Card, Chip, ChipRow, ErrorText, Field, colors, openWhatsApp, styles } from "../../components/ui";
import { ROLE_LABELS } from "../../lib/shared";
import { useSession } from "../../lib/session";
import { webUrl } from "../../lib/web";
import { cancelInvite, getTeam, inviteLink, inviteMember, type Invite, type MemberStats } from "../../lib/tools";
import { Segments, TextLink, Tile, Tiles, ToolHeader } from "./common";

const PERIODS = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" }
] as const;

function ago(iso: string | null) {
  if (!iso) return "never";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(1, mins)} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  return `${Math.round(mins / 1440)} days ago`;
}

/** Who is working on what, and invites (web: /dashboard/team). Owners and managers only. */
export function TeamScreen() {
  const { org, session, canSeeAllLeads } = useSession();
  const [days, setDays] = useState<"7" | "30" | "90">("7");
  const [data, setData] = useState<{ members: MemberStats[]; invites: Invite[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!org || !canSeeAllLeads) return;
    setError(null);
    try {
      setData(await getTeam(org.orgId, Number(days)));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [org, days, canSeeAllLeads]);
  useEffect(() => {
    load();
  }, [load]);

  if (!canSeeAllLeads) {
    return (
      <View style={[styles.screen, styles.content]}>
        <ToolHeader title="Team" sub="Only the agency owner and managers can see the team page." />
      </View>
    );
  }

  const members = data?.members ?? [];
  const totals = members.reduce((t, m) => ({ calls: t.calls + m.calls, overdue: t.overdue + m.overdue, won: t.won + m.won }), { calls: 0, overdue: 0, won: 0 });

  return (
    <FormScroll
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <ToolHeader title="Team" sub="Who is working on what, and who needs help." />
      <Segments value={days} onChange={setDays} options={[...PERIODS]} />
      <ErrorText message={error} />
      <Tiles>
        <Tile label="People" value={members.length} />
        <Tile label="Calls logged" value={totals.calls} />
        <Tile label="Overdue follow-ups" value={totals.overdue} alert={totals.overdue > 0} />
        <Tile label="Deals won" value={totals.won} />
      </Tiles>
      {members.map((m) => (
        <Card key={m.user_id} style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Avatar name={m.full_name || m.email} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>
                {m.full_name || m.email || "Team member"}
                {m.user_id === session?.user.id ? <Text style={styles.rowSub}> (you)</Text> : null}
              </Text>
              <Text style={styles.rowSub}>
                {ROLE_LABELS[m.role] ?? m.role} · active {ago(m.last_seen_at)}
              </Text>
            </View>
          </View>
          <Text style={{ fontSize: 13, color: colors.foreground }}>
            {m.open_leads} open · {m.due_today} due today ·{" "}
            <Text style={m.overdue ? { color: colors.danger, fontWeight: "700" } : undefined}>{m.overdue} overdue</Text>
          </Text>
          <Text style={styles.rowSub}>
            {m.calls} calls ({m.connected_calls} connected) · {m.whatsapps} WhatsApps · {m.visits_done} visits · {m.won} won
          </Text>
        </Card>
      ))}
      {org ? <InviteCard orgId={org.orgId} orgName={org.orgName} isOwner={org.role === "owner"} invites={data?.invites ?? []} onChanged={load} /> : null}
      <Text style={[styles.rowSub, { fontSize: 12 }]}>Changing roles, removing people and moving leads between people are on the web CRM (Team).</Text>
    </FormScroll>
  );
}

function shareInvite(link: string, agency: string) {
  const text = `Join ${agency} on Brix4. Open this link and sign up or log in with your email: ${webUrl(link)}`;
  Share.share({ message: text }).catch(() => openWhatsApp(null, text));
}

function InviteCard({ orgId, orgName, isOwner, invites, onChanged }: { orgId: string; orgName: string; isOwner: boolean; invites: Invite[]; onChanged: () => void }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("telecaller");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const roles = isOwner ? ["manager", "telecaller", "field_agent"] : ["telecaller", "field_agent"];

  async function invite() {
    setBusy(true);
    setError(null);
    const res = await inviteMember(orgId, email, role);
    setBusy(false);
    if (res.error) return setError(res.error);
    setEmail("");
    onChanged();
    if (res.link) shareInvite(res.link, orgName);
  }

  return (
    <Card>
      <Text style={styles.label}>Invite someone</Text>
      <Text style={styles.rowSub}>They sign up or log in with this email and join your agency. Telecallers and field agents see only the leads assigned to them.</Text>
      <Field label="Their email" placeholder="name@example.com" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <ChipRow>
        {roles.map((r) => (
          <Chip key={r} label={ROLE_LABELS[r]} selected={role === r} onPress={() => setRole(r)} />
        ))}
      </ChipRow>
      <ErrorText message={error} />
      <Button title="Create invite and share link" icon="share-social-outline" onPress={invite} loading={busy} />
      {invites.length ? <Text style={[styles.label, { marginTop: 6 }]}>Waiting to join</Text> : null}
      {invites.map((i) => (
        <View key={i.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "600", color: colors.foreground }}>{i.email}</Text>
            <Text style={styles.rowSub}>{ROLE_LABELS[i.role] ?? i.role}</Text>
          </View>
          <TextLink title="Share link" onPress={() => shareInvite(inviteLink(i.token), orgName)} />
          <TextLink
            title="Cancel"
            danger
            onPress={() =>
              Alert.alert(`Cancel the invite for ${i.email}?`, undefined, [
                { text: "Keep", style: "cancel" },
                { text: "Cancel invite", style: "destructive", onPress: () => cancelInvite(orgId, i.id).then(onChanged) }
              ])
            }
          />
        </View>
      ))}
    </Card>
  );
}
