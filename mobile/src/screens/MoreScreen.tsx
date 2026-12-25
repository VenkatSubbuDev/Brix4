import { useEffect, useState } from "react";
import { openCrm, openWeb } from "../lib/web";
import { Pressable, ScrollView, Share, Text, View } from "react-native";
import { LinkGroup, LinkRow } from "../components/LinkRows";
import { NotificationBell } from "../components/NotificationBell";
import { Avatar, Button, Card, Chip, ChipRow, colors, styles } from "../components/ui";
import { askToDeleteAccount, emailHelp, rateApp, shareApp } from "../lib/app-links";
import { getProfileCard, siteUrl } from "../lib/data";
import { useMode } from "../lib/mode";
import { ROLE_LABELS } from "../lib/shared";
import { useSession } from "../lib/session";
import { signOut } from "../lib/push";
import { getAgencySettings } from "../lib/tools";

/** The agent's Account tab: profile, own numbers, agency, settings, help. */
export function MoreScreen({ open, refreshKey }: { open: (page: "profile" | "performance" | "notifications" | "settings") => void; refreshKey: number }) {
  const { session, memberships, org, switchOrg } = useSession();
  const { setMode } = useMode();
  const [name, setName] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  useEffect(() => {
    if (session)
      getProfileCard(session.user.id).then((p) => {
        setName(p.name);
        setAvatarUrl(p.avatarUrl);
      });
  }, [session, refreshKey]);

  const orgId = org?.orgId;
  const [agency, setAgency] = useState<{ slug: string | null; plan: string } | null>(null);
  useEffect(() => {
    setAgency(null);
    if (orgId) getAgencySettings(orgId).then(setAgency).catch(() => {});
  }, [orgId, refreshKey]);
  const site = agency?.slug ? siteUrl(agency.slug) : null;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={styles.h1}>Account</Text>
        <NotificationBell />
      </View>
      <Pressable onPress={() => open("profile")} style={({ pressed }) => [styles.card, { flexDirection: "row", alignItems: "center", gap: 14 }, pressed && { opacity: 0.85 }]}>
        <Avatar name={name || session?.user.email} url={avatarUrl} size={52} />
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

      <LinkGroup title="My work">
        <LinkRow icon="stats-chart-outline" label="My performance" sub="Leads, calls, visits and deals" onPress={() => open("performance")} />
        <LinkRow icon="notifications-outline" label="Notification settings" onPress={() => open("notifications")} last />
      </LinkGroup>

      <LinkGroup title="My agency">
        {site ? (
          <LinkRow icon="share-social-outline" label="Share my agency site" sub={site.replace("https://", "")} onPress={() => Share.share({ message: `See ${org?.orgName}'s properties: ${site}` })} />
        ) : null}
        <LinkRow
          icon="settings-outline"
          label="Agency settings and plan"
          sub={agency ? `Plan: ${agency.plan === "pilot" ? "free pilot" : agency.plan}` : undefined}
          onPress={() => open("settings")}
        />
        <LinkRow icon="globe-outline" label="Open the full CRM on the web" sub="CSV import and owner records" onPress={() => openCrm()} last />
      </LinkGroup>

      <LinkGroup title="Help and more">
        <LinkRow icon="search-outline" label="Find a home" sub="Switch to home search" onPress={() => setMode("buyer")} />
        <LinkRow icon="help-circle-outline" label="Help and feedback" onPress={emailHelp} />
        <LinkRow icon="star-outline" label="Rate the app" onPress={rateApp} />
        <LinkRow icon="share-outline" label="Share the app" onPress={shareApp} />
        <LinkRow icon="document-text-outline" label="Terms of use" onPress={() => openWeb("https://brix4.com/terms")} />
        <LinkRow icon="shield-checkmark-outline" label="Privacy policy" onPress={() => openWeb("https://brix4.com/privacy")} />
        <LinkRow icon="trash-outline" label="Delete my account" danger onPress={askToDeleteAccount} last />
      </LinkGroup>

      <Text style={styles.muted}>Rentals, campaigns, messages, reports and your team are under More tools on Home.</Text>
      <Button title="Log out" icon="log-out-outline" variant="secondary" onPress={signOut} />
    </ScrollView>
  );
}
