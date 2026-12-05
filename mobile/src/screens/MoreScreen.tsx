import { ScrollView, Text } from "react-native";
import { Button, Card, Chip, ChipRow, styles } from "../components/ui";
import { ROLE_LABELS } from "../lib/shared";
import { useSession } from "../lib/session";
import { supabase } from "../lib/supabase";

export function MoreScreen() {
  const { session, memberships, org, switchOrg } = useSession();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.h1}>Account</Text>
      <Card>
        <Text style={styles.label}>Signed in as</Text>
        <Text style={styles.muted}>{session?.user.email}</Text>
        {org ? (
          <Text style={styles.muted}>
            {org.orgName} · {ROLE_LABELS[org.role] ?? org.role}
          </Text>
        ) : null}
      </Card>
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
      <Text style={styles.muted}>
        Properties, campaigns, CSV import and team settings are on the Brix4 website for now.
      </Text>
      <Button title="Log out" variant="secondary" onPress={() => supabase.auth.signOut()} />
    </ScrollView>
  );
}
