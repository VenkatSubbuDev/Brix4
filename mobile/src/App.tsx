import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { BackHandler, Pressable, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { CallPrompt } from "./components/CallPrompt";
import { Button, Centered, ErrorText, Icon, colors, styles, type IconName } from "./components/ui";
import { CallProvider } from "./lib/calls";
import { SessionProvider, useSession } from "./lib/session";
import { supabase } from "./lib/supabase";
import { AddLeadScreen } from "./screens/AddLeadScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { LeadScreen } from "./screens/LeadScreen";
import { LeadsScreen } from "./screens/LeadsScreen";
import { LoginScreen } from "./screens/LoginScreen";
import { MoreScreen } from "./screens/MoreScreen";
import { PropertiesScreen } from "./screens/PropertiesScreen";
import { PropertyScreen } from "./screens/PropertyScreen";

type Tab = "home" | "leads" | "properties" | "more";
type Route = { name: "lead"; id: string } | { name: "property"; id: string } | { name: "addLead" };

const TABS: { key: Tab; label: string; icon: IconName; activeIcon: IconName }[] = [
  { key: "home", label: "Home", icon: "home-outline", activeIcon: "home" },
  { key: "leads", label: "Leads", icon: "people-outline", activeIcon: "people" },
  { key: "properties", label: "Listings", icon: "business-outline", activeIcon: "business" },
  { key: "more", label: "Account", icon: "person-circle-outline", activeIcon: "person-circle" }
];

export default function App() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <CallProvider>
          <StatusBar style="dark" />
          <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top", "bottom"]}>
            <Root />
          </SafeAreaView>
        </CallProvider>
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

/** Bottom tabs plus a small stack for lead and listing pages. Android's back button pops the stack. */
function Main() {
  const [tab, setTab] = useState<Tab>("home");
  const [stack, setStack] = useState<Route[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const top = stack[stack.length - 1];

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (stack.length === 0) return false;
      setStack((s) => s.slice(0, -1));
      return true;
    });
    return () => sub.remove();
  }, [stack.length]);

  const push = (r: Route) => setStack((s) => [...s, r]);
  const openLead = (id: string) => push({ name: "lead", id });
  const openProperty = (id: string) => push({ name: "property", id });
  const back = () => setStack((s) => s.slice(0, -1));
  const refresh = () => setRefreshKey((k) => k + 1);

  let content;
  if (top) {
    content = (
      <View style={{ flex: 1 }}>
        <Pressable
          onPress={back}
          accessibilityRole="button"
          style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 12 }}
        >
          <Icon name="chevron-back" color={colors.brand} />
          <Text style={{ color: colors.brand, fontWeight: "600", fontSize: 15 }}>Back</Text>
        </Pressable>
        {top.name === "lead" ? (
          <LeadScreen key={top.id} id={top.id} onBack={back} openProperty={openProperty} refreshKey={refreshKey} />
        ) : top.name === "property" ? (
          <PropertyScreen key={top.id} id={top.id} openLead={openLead} />
        ) : (
          <AddLeadScreen onCreated={(id) => setStack((s) => [...s.slice(0, -1), { name: "lead", id }])} />
        )}
      </View>
    );
  } else {
    content = (
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1 }}>
          {tab === "home" ? (
            <HomeScreen openLead={openLead} addLead={() => push({ name: "addLead" })} goTo={setTab} refreshKey={refreshKey} />
          ) : null}
          {tab === "leads" ? <LeadsScreen openLead={openLead} addLead={() => push({ name: "addLead" })} /> : null}
          {tab === "properties" ? <PropertiesScreen openProperty={openProperty} /> : null}
          {tab === "more" ? <MoreScreen /> : null}
        </View>
        <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface }}>
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <Pressable
                key={t.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setTab(t.key)}
                style={{ flex: 1, alignItems: "center", paddingTop: 8, paddingBottom: 6, gap: 2 }}
              >
                <Icon name={active ? t.activeIcon : t.icon} size={22} color={active ? colors.brand : colors.muted} />
                <Text style={{ fontSize: 11, fontWeight: "600", color: active ? colors.brand : colors.muted }}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <>
      {content}
      <CallPrompt onSaved={refresh} />
    </>
  );
}
