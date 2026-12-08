import { useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { Button, Card, Chip, ChipRow, Icon, colors, styles, type IconName } from "../components/ui";
import { getProfileName } from "../lib/data";
import { useMode } from "../lib/mode";
import { ROLE_LABELS } from "../lib/shared";
import { useSession } from "../lib/session";
import { supabase } from "../lib/supabase";

/** Opens an email to support asking to delete the account (Google Play requires an in-app way to ask). */
export const DELETE_ACCOUNT_URL = "mailto:support@brix4.com?subject=Delete%20my%20Brix4%20account&body=Please%20delete%20my%20Brix4%20account%20and%20its%20data.";

/** The agent's Account tab: profile, agency, links to the web CRM, switch to home search, log out. */
export function MoreScreen({ openProfile }: { openProfile: () => void }) {
  const { session, memberships, org, switchOrg } = useSession();
  const { setMode } = useMode();
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    if (session) getProfileName(session.user.id).then(setName);
  }, [session]);

  const initials = (name || session?.user.email || "?")
    .split(/[\s@]/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.h1}>Account</Text>
      <Pressable onPress={openProfile} style={({ pressed }) => [styles.card, { flexDirection: "row", alignItems: "center", gap: 14 }, pressed && { opacity: 0.85 }]}>
        <View style={[styles.avatar, { width: 52, height: 52, borderRadius: 26 }]}>
          <Text style={{ color: colors.brand, fontWeight: "700", fontSize: 18 }}>{initials}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.rowTitle}>{name || "Add your name"}</Text>
          <Text style={styles.rowSub} numberOfLines={1}>{session?.user.email}</Text>
          {org ? <Text style={styles.rowSub}>{org.orgName} · {ROLE_LABELS[org.role] ?? org.role}</Text> : null}
        </View>
        <Text style={{ color: colors.brand, fontWeight: "600" }}>Edit</Text>
      </Pressable>

      {memberships.length > 1 ? (
        <Card>
          <Text style={styles.label}>Agency</Text>
          <ChipRow>
            {memberships.map((m) => (
              <Chip key={m.orgId} label={m.orgName} selected={m.orgId === org?.orgId} onPress={() => switchOrg(m.orgId)} />
            ))}
          </ChipRow>
        </Card>
      ) : null}

      <View style={[styles.card, { padding: 0, gap: 0, overflow: "hidden" }]}>
        <LinkRow icon="globe-outline" label="Open the full CRM on the web" onPress={() => Linking.openURL("https://agent.brix4.com/dashboard")} />
        <LinkRow icon="search-outline" label="Find a home (switch to home search)" onPress={() => setMode("buyer")} />
        <LinkRow icon="help-circle-outline" label="Help and feedback" onPress={() => Linking.openURL("mailto:support@brix4.com?subject=Brix4%20app")} />
        <LinkRow icon="shield-checkmark-outline" label="Privacy policy" onPress={() => Linking.openURL("https://brix4.com/privacy")} />
        <LinkRow icon="trash-outline" label="Delete my account" onPress={() => Linking.openURL(DELETE_ACCOUNT_URL)} last />
      </View>

      <Text style={styles.muted}>Campaigns, CSV import, deals and team settings are on the web CRM for now.</Text>
      <Button title="Log out" icon="log-out-outline" variant="secondary" onPress={() => supabase.auth.signOut()} />
    </ScrollView>
  );
}

function LinkRow({ icon, label, onPress, last }: { icon: IconName; label: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
        !last && { borderBottomWidth: 1, borderBottomColor: colors.border },
        pressed && { backgroundColor: colors.surfaceMuted }
      ]}
    >
      <Icon name={icon} size={20} color={colors.brand} />
      <Text style={{ flex: 1, fontSize: 15, color: colors.foreground }}>{label}</Text>
      <Icon name="chevron-forward" color={colors.muted} />
    </Pressable>
  );
}
