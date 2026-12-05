import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { BackHandler, Pressable, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Button, Centered, ErrorText, colors, styles } from "./components/ui";
import { SessionProvider, useSession } from "./lib/session";
import { supabase } from "./lib/supabase";
import { AddLeadScreen } from "./screens/AddLeadScreen";
import { LeadScreen } from "./screens/LeadScreen";
import { LeadsScreen } from "./screens/LeadsScreen";
import { LoginScreen } from "./screens/LoginScreen";
import { MoreScreen } from "./screens/MoreScreen";
import { TodayScreen } from "./screens/TodayScreen";

type Tab = "today" | "leads" | "more";
type Route = { name: "lead"; id: string } | { name: "addLead" };

const TABS: { key: Tab; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "leads", label: "Leads" },
  { key: "more", label: "Account" }
];

export default function App() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top", "bottom"]}>
          <Root />
        </SafeAreaView>
      </SessionProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const { loading, session, org, error, reload } = useSession();
  if (loading) {
    return (
      <Centered>
        <Text style={styles.muted}>Loading…</Text>
      </Centered>
    );
  }
  if (!session) return <LoginScreen />;
  if (!org) {
    return (
      <Centered>
        <ErrorText message={error ?? "Your account isn't part of an agency yet."} />
        <Button title="Try again" onPress={reload} />
        <Button title="Log out" variant="secondary" onPress={() => supabase.auth.signOut()} />
      </Centered>
    );
  }
  return <Main />;
}

/** A bottom tab bar plus a small stack for lead pages. Android's back button pops the stack. */
function Main() {
  const [tab, setTab] = useState<Tab>("today");
  const [stack, setStack] = useState<Route[]>([]);
  const top = stack[stack.length - 1];

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (stack.length === 0) return false;
      setStack((s) => s.slice(0, -1));
      return true;
    });
    return () => sub.remove();
  }, [stack.length]);

  const openLead = (id: string) => setStack((s) => [...s, { name: "lead", id }]);
  const back = () => setStack((s) => s.slice(0, -1));

  if (top) {
    return (
      <View style={{ flex: 1 }}>
        <Pressable onPress={back} accessibilityRole="button" style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
          <Text style={{ color: colors.brand, fontWeight: "600", fontSize: 15 }}>‹ Back</Text>
        </Pressable>
        {top.name === "lead" ? (
          <LeadScreen key={top.id} id={top.id} onBack={back} />
        ) : (
          <AddLeadScreen onCreated={(id) => setStack((s) => [...s.slice(0, -1), { name: "lead", id }])} />
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        {tab === "today" ? <TodayScreen openLead={openLead} /> : null}
        {tab === "leads" ? (
          <LeadsScreen openLead={openLead} addLead={() => setStack((s) => [...s, { name: "addLead" }])} />
        ) : null}
        {tab === "more" ? <MoreScreen /> : null}
      </View>
      <View
        style={{
          flexDirection: "row",
          borderTopWidth: 1,
          borderTopColor: colors.border,
          backgroundColor: colors.surface
        }}
      >
        {TABS.map((t) => (
          <Pressable
            key={t.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t.key }}
            onPress={() => setTab(t.key)}
            style={{ flex: 1, alignItems: "center", paddingVertical: 14 }}
          >
            <Text style={{ fontWeight: "600", color: tab === t.key ? colors.brand : colors.muted }}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
