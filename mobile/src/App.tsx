import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { CallPrompt } from "./components/CallPrompt";
import { Button, Centered, ErrorText, Icon, colors, openWhatsApp, styles, type IconName } from "./components/ui";
import { CallProvider } from "./lib/calls";
import { InboxProvider } from "./lib/inbox";
import { ModeProvider, useMode } from "./lib/mode";
import { SessionProvider, useSession } from "./lib/session";
import { signOut, usePushRegistration, usePushTarget } from "./lib/push";
import type { PushTarget } from "./lib/push-target";
import { findLeadChat, messageLead } from "./lib/tools";
import { useBackHandler, useNavigation } from "./lib/useBack";
import { AgentNotificationsScreen, MyPerformanceScreen } from "./screens/AccountPages";
import { AddLeadScreen } from "./screens/AddLeadScreen";
import { AddPropertyScreen } from "./screens/AddPropertyScreen";
import { DealsScreen } from "./screens/DealsScreen";
import { FollowUpsScreen, type Bucket } from "./screens/FollowUpsScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { InboxScreen } from "./screens/InboxScreen";
import { LeadScreen } from "./screens/LeadScreen";
import { LeadsScreen } from "./screens/LeadsScreen";
import { LoginScreen } from "./screens/LoginScreen";
import { MoreScreen } from "./screens/MoreScreen";
import { PropertiesScreen } from "./screens/PropertiesScreen";
import { ProfileScreen } from "./screens/ProfileScreen";
import { PropertyScreen } from "./screens/PropertyScreen";
import { VisitsScreen } from "./screens/VisitsScreen";
import { WelcomeScreen } from "./screens/WelcomeScreen";
import { BuyerApp } from "./screens/buyer/BuyerApp";
import { CampaignsScreen } from "./screens/tools/CampaignsScreen";
import { ChatScreen, MessagesScreen, NewChatScreen } from "./screens/tools/MessagesScreen";
import { RentalsScreen } from "./screens/tools/RentalsScreen";
import { ReportsScreen } from "./screens/tools/ReportsScreen";
import { SettingsScreen } from "./screens/tools/SettingsScreen";
import { TeamScreen } from "./screens/tools/TeamScreen";

type Tab = "home" | "followups" | "leads" | "properties" | "more";
export type ToolName = "rentals" | "campaigns" | "messages" | "reports" | "team" | "settings";
type Route =
  | { name: "lead"; id: string }
  | { name: "property"; id: string }
  | { name: "chat"; id: string }
  | { name: "newChat"; lead: { id: string; full_name: string; phone?: string | null } }
  | { name: "inbox" }
  | { name: "addLead" }
  | { name: "addProperty" }
  | { name: "profile" }
  | { name: "performance" }
  | { name: "notifications" }
  | { name: "visits" }
  | { name: "deals" }
  | { name: ToolName };

const TABS: { key: Tab; label: string; icon: IconName; activeIcon: IconName }[] = [
  { key: "home", label: "Home", icon: "home-outline", activeIcon: "home" },
  { key: "followups", label: "Follow-ups", icon: "alarm-outline", activeIcon: "alarm" },
  { key: "leads", label: "Leads", icon: "people-outline", activeIcon: "people" },
  { key: "properties", label: "Listings", icon: "business-outline", activeIcon: "business" },
  { key: "more", label: "Account", icon: "person-circle-outline", activeIcon: "person-circle" }
];

export default function App() {
  return (
    <SafeAreaProvider>
      <ModeProvider>
        <SessionProvider>
          <CallProvider>
            <StatusBar style="dark" />
            <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={["top", "bottom"]}>
              {process.env.EXPO_PUBLIC_APP_ENV === "qa" ? (
                <Text style={{ backgroundColor: "#b45309", color: "#fff", textAlign: "center", fontSize: 11, fontWeight: "700", paddingVertical: 2 }}>
                  TEST VERSION · test data only
                </Text>
              ) : null}
              <Root />
            </SafeAreaView>
          </CallProvider>
        </SessionProvider>
      </ModeProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const { ready, mode, setMode } = useMode();
  const { loading, session, org, error, reload } = useSession();
  usePushRegistration(session?.user.id);
  // A tapped notification may belong to the other side of the app: switch, and let that side open the page.
  usePushTarget(ready, (t) => {
    if (t.mode !== mode) setMode(t.mode);
    return false;
  });
  // Before the CRM opens, back returns to the welcome screen instead of closing the app.
  const outside = mode === "agent" && !loading && (!session || !org);
  useBackHandler(() => {
    setMode(null);
    return true;
  }, outside);
  if (!ready) return null;
  if (!mode) return <WelcomeScreen onChoose={setMode} />;
  if (mode === "buyer") return <BuyerApp />;
  if (loading) {
    return (
      <Centered>
        <Text style={styles.muted}>Loading…</Text>
      </Centered>
    );
  }
  if (!session) return <LoginScreen audience="agent" onBack={() => setMode(null)} />;
  if (!org) {
    return (
      <Centered>
        <ErrorText message={error ?? "Your account isn't part of an agency yet."} />
        <Button title="Try again" onPress={reload} />
        <Button title="Log out" variant="secondary" onPress={signOut} />
        <Button title="Find a home instead" variant="secondary" onPress={() => setMode("buyer")} />
      </Centered>
    );
  }
  return <Main />;
}

/** Bottom tabs plus a small stack for lead and listing pages. lib/useBack.ts decides what Android's back button does. */
function Main() {
  const { tab, setTab, setStack, top, push, back } = useNavigation<Tab, Route>("home");
  const [refreshKey, setRefreshKey] = useState(0);
  const [bucket, setBucket] = useState<Bucket | null>(null);
  const [visited, setVisited] = useState<Record<Tab, boolean>>({ home: true, followups: false, leads: false, properties: false, more: false });
  useEffect(() => setVisited((v) => (v[tab] ? v : { ...v, [tab]: true })), [tab]);

  const openLead = (id: string) => push({ name: "lead", id });
  const openProperty = (id: string) => push({ name: "property", id });
  const refresh = () => setRefreshKey((k) => k + 1);
  const openTarget = (t: PushTarget) => {
    if (t.mode !== "agent") return false;
    if (t.name === "properties") {
      setStack([]);
      setTab("properties");
      return true;
    }
    push(t.name === "lead" || t.name === "chat" ? { name: t.name, id: t.id } : { name: t.name });
    return true;
  };
  usePushTarget(true, openTarget);
  const openInbox = useCallback(() => setStack((s) => [...s, { name: "inbox" }]), [setStack]);
  const openChat = useCallback(
    (lead: { id: string; full_name: string }, chatId?: string) => setStack((s) => [...s, chatId ? { name: "chat", id: chatId } : { name: "newChat", lead }]),
    [setStack]
  );

  const stackView = top ? (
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
          <PropertyScreen key={top.id} id={top.id} openLead={openLead} onChanged={refresh} />
        ) : top.name === "profile" ? (
          <ProfileScreen
            onSaved={() => {
              refresh();
              back();
            }}
            onPhotoChanged={refresh}
          />
        ) : top.name === "performance" ? (
          <MyPerformanceScreen />
        ) : top.name === "notifications" ? (
          <AgentNotificationsScreen />
        ) : top.name === "visits" ? (
          <VisitsScreen openLead={openLead} openProperty={openProperty} />
        ) : top.name === "deals" ? (
          <DealsScreen openLead={openLead} />
        ) : top.name === "rentals" ? (
          <RentalsScreen />
        ) : top.name === "campaigns" ? (
          <CampaignsScreen />
        ) : top.name === "messages" ? (
          <MessagesScreen openChat={(id) => push({ name: "chat", id })} />
        ) : top.name === "chat" ? (
          <ChatScreen key={top.id} id={top.id} openLead={openLead} />
        ) : top.name === "newChat" ? (
          <NewChatScreen
            key={top.lead.id}
            title={top.lead.full_name}
            hint="They get your message in the Brix4 app, on brix4.com and by email."
            unreachable={<NotOnBrix4 lead={top.lead} />}
            find={() => findLeadChat(top.lead.id)}
            send={(body) => messageLead(top.lead.id, body)}
            onStarted={(id) => setStack((s) => [...s.filter((r) => r.name !== "newChat"), { name: "chat", id }])}
          />
        ) : top.name === "inbox" ? (
          <InboxScreen side="agent" open={openTarget} openSettings={() => push({ name: "notifications" })} />
        ) : top.name === "reports" ? (
          <ReportsScreen />
        ) : top.name === "team" ? (
          <TeamScreen />
        ) : top.name === "settings" ? (
          <SettingsScreen />
        ) : top.name === "addProperty" ? (
          <AddPropertyScreen
            onCreated={(id) => {
              refresh();
              setStack((s) => [...s.slice(0, -1), { name: "property", id }]);
            }}
          />
        ) : (
          <AddLeadScreen onCreated={(id) => setStack((s) => [...s.slice(0, -1), { name: "lead", id }])} />
        )}
      </View>
    ) : null;

  // The tabs stay mounted under an open lead or listing, so going back doesn't reload them.
  const tabsView = (
      <View style={{ flex: 1, display: top ? "none" : "flex" }}>
        <View style={{ flex: 1 }}>
          {/* Tabs stay mounted once opened, so switching back is instant instead of reloading. */}
          <TabPane show={tab === "home"} visited={visited.home}>
            <HomeScreen
              openLead={openLead}
              addLead={() => push({ name: "addLead" })}
              addProperty={() => push({ name: "addProperty" })}
              goTo={setTab}
              openVisits={() => push({ name: "visits" })}
              openDeals={() => push({ name: "deals" })}
              openTool={(name) => push({ name })}
              openAccount={() => setTab("more")}
              openFollowUps={(b) => {
                setBucket(b);
                setTab("followups");
              }}
              refreshKey={refreshKey}
            />
          </TabPane>
          <TabPane show={tab === "followups"} visited={visited.followups}>
            <FollowUpsScreen openLead={openLead} refreshKey={refreshKey} initialBucket={bucket} />
          </TabPane>
          <TabPane show={tab === "leads"} visited={visited.leads}>
            <LeadsScreen openLead={openLead} addLead={() => push({ name: "addLead" })} />
          </TabPane>
          <TabPane show={tab === "properties"} visited={visited.properties}>
            <PropertiesScreen openProperty={openProperty} addProperty={() => push({ name: "addProperty" })} refreshKey={refreshKey} />
          </TabPane>
          <TabPane show={tab === "more"} visited={visited.more}>
            <MoreScreen open={(name) => push({ name })} refreshKey={refreshKey} />
          </TabPane>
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

  return (
    <InboxProvider side="agent" openInbox={openInbox} openChat={openChat}>
      {stackView}
      {tabsView}
      <CallPrompt onSaved={refresh} />
    </InboxProvider>
  );
}

/** Leads added by hand or from other sites have no Brix4 account, so a chat would reach nobody. */
function NotOnBrix4({ lead }: { lead: { full_name: string; phone?: string | null } }) {
  const first = lead.full_name.split(" ")[0];
  return (
    <>
      <Text style={styles.muted}>{first} didn&apos;t contact you through a Brix4 account, so a chat message can&apos;t reach them here. Call or WhatsApp instead.</Text>
      {lead.phone ? <Button title={`WhatsApp ${first}`} icon="logo-whatsapp" variant="whatsapp" onPress={() => openWhatsApp(lead.phone!, `Hi ${first}, `)} /> : null}
    </>
  );
}

function TabPane({ show, visited, children }: { show: boolean; visited: boolean; children: React.ReactNode }) {
  if (!visited) return null;
  return <View style={{ flex: 1, display: show ? "flex" : "none" }}>{children}</View>;
}
