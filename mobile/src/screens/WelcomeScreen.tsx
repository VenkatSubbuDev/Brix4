import { Image, Pressable, ScrollView, Text, View } from "react-native";
import { openWeb } from "../lib/web";
import { Icon, colors, styles, type IconName } from "../components/ui";
import type { AppMode } from "../lib/mode";

const CHOICES: { key: AppMode | "owner"; icon: IconName; title: string; body: string }[] = [
  { key: "buyer", icon: "search", title: "Rent or buy a home", body: "Flats, houses, plots and offices. Call or WhatsApp owners and agents directly." },
  { key: "owner", icon: "home-outline", title: "Rent out or sell my property", body: "Post your property free on brix4.com. No brokerage." },
  { key: "agent", icon: "briefcase-outline", title: "I'm an agent or broker", body: "Free CRM: leads, follow-ups, site visits and your own website." }
];

/** First screen on a new phone: what are you here for? */
export function WelcomeScreen({ onChoose }: { onChoose: (mode: AppMode) => void }) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 20, gap: 14 }}>
      <View style={{ alignItems: "center", gap: 6, marginBottom: 10 }}>
        <Image source={require("../../assets/icon.png")} style={{ width: 72, height: 72, borderRadius: 18 }} />
        <Text style={[styles.h1, { fontSize: 28 }]}>Welcome to Brix4</Text>
        <Text style={[styles.muted, { textAlign: "center" }]}>What brings you here today?</Text>
      </View>
      {CHOICES.map((c) => (
        <Pressable
          key={c.key}
          accessibilityRole="button"
          onPress={() => {
            if (c.key === "owner") {
              // Owners post on the website for now; the app keeps them in the home search afterwards.
              onChoose("buyer");
              openWeb("https://brix4.com/post-property");
            } else onChoose(c.key);
          }}
          style={({ pressed }) => [
            styles.card,
            { flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
            pressed && { backgroundColor: colors.surfaceMuted }
          ]}
        >
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" }}>
            <Icon name={c.icon} size={24} color={colors.brand} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: colors.foreground }}>{c.title}</Text>
            <Text style={styles.rowSub}>{c.body}</Text>
          </View>
          <Icon name="chevron-forward" color={colors.muted} />
        </Pressable>
      ))}
      <Text style={[styles.muted, { textAlign: "center", fontSize: 12 }]}>You can switch any time from the Account tab.</Text>
    </ScrollView>
  );
}
