import { useCallback, useEffect, useState } from "react";
import { openWeb } from "../../lib/web";
import { ActivityIndicator, BackHandler, FlatList, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { ListingCard } from "../../components/ListingCard";
import { Button, Card, Icon, colors, styles, type IconName } from "../../components/ui";
import { useMode } from "../../lib/mode";
import { getSaved, listingsByIds, toggleSaved, type Listing } from "../../lib/portal";
import { useSession } from "../../lib/session";
import { supabase } from "../../lib/supabase";
import { LoginScreen } from "../LoginScreen";
import { DELETE_ACCOUNT_URL } from "../MoreScreen";
import { ListingScreen } from "./ListingScreen";
import { SearchScreen } from "./SearchScreen";

type Tab = "search" | "saved" | "account";
type Route = { name: "listing"; id: string } | { name: "login" };

const TABS: { key: Tab; label: string; icon: IconName; activeIcon: IconName }[] = [
  { key: "search", label: "Search", icon: "search-outline", activeIcon: "search" },
  { key: "saved", label: "Saved", icon: "heart-outline", activeIcon: "heart" },
  { key: "account", label: "Account", icon: "person-circle-outline", activeIcon: "person-circle" }
];

/** The app for home seekers: the brix4.com search, a shortlist on the phone, and an optional account. */
export function BuyerApp() {
  const { session } = useSession();
  const [tab, setTab] = useState<Tab>("search");
  const [stack, setStack] = useState<Route[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const top = stack[stack.length - 1];

  useEffect(() => {
    getSaved().then(setSaved);
  }, []);

  // Signing in closes the sign-in page.
  useEffect(() => {
    if (session) setStack((s) => s.filter((r) => r.name !== "login"));
  }, [session]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!stack.length) return false;
      setStack((s) => s.slice(0, -1));
      return true;
    });
    return () => sub.remove();
  }, [stack.length]);

  const toggle = useCallback(async (id: string) => {
    const nowSaved = await toggleSaved(id);
    setSaved((s) => (nowSaved ? [id, ...s] : s.filter((x) => x !== id)));
  }, []);
  const push = (r: Route) => setStack((s) => [...s, r]);
  const back = () => setStack((s) => s.slice(0, -1));
  const openListing = (id: string) => push({ name: "listing", id });

  if (top?.name === "login") return <LoginScreen audience="buyer" onBack={back} />;

  return (
    <>
      {top?.name === "listing" ? (
        <View style={{ flex: 1 }}>
          <Pressable onPress={back} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 4, padding: 12 }}>
            <Icon name="chevron-back" color={colors.brand} />
            <Text style={{ color: colors.brand, fontWeight: "600", fontSize: 15 }}>Back</Text>
          </Pressable>
          <ListingScreen
            key={top.id}
            id={top.id}
            saved={saved.includes(top.id)}
            toggleSave={() => toggle(top.id)}
            signIn={() => push({ name: "login" })}
          />
        </View>
      ) : null}
      <View style={{ flex: 1, display: top ? "none" : "flex" }}>
        <View style={{ flex: 1 }}>
          <View style={{ flex: 1, display: tab === "search" ? "flex" : "none" }}>
            <SearchScreen openListing={openListing} saved={saved} toggleSave={toggle} />
          </View>
          {tab === "saved" ? <SavedScreen ids={saved} openListing={openListing} toggleSave={toggle} /> : null}
          {tab === "account" ? <BuyerAccount signIn={() => push({ name: "login" })} /> : null}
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
    </>
  );
}

function SavedScreen({ ids, openListing, toggleSave }: { ids: string[]; openListing: (id: string) => void; toggleSave: (id: string) => void }) {
  const [listings, setListings] = useState<Listing[] | null>(null);
  useEffect(() => {
    listingsByIds(ids).then(setListings).catch(() => setListings([]));
  }, [ids]);
  return (
    <FlatList
      style={styles.screen}
      data={listings ?? []}
      keyExtractor={(l) => l.id}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      ListHeaderComponent={<Text style={styles.h1}>Saved homes</Text>}
      renderItem={({ item }) => <ListingCard listing={item} onPress={() => openListing(item.id)} saved onToggleSave={() => toggleSave(item.id)} />}
      ListEmptyComponent={
        listings ? (
          <View style={{ alignItems: "center", padding: 32, gap: 8 }}>
            <Icon name="heart-outline" size={40} color={colors.muted} />
            <Text style={[styles.muted, { textAlign: "center" }]}>Tap the heart on a home to save it here.</Text>
          </View>
        ) : (
          <ActivityIndicator color={colors.brand} />
        )
      }
    />
  );
}

function BuyerAccount({ signIn }: { signIn: () => void }) {
  const { session } = useSession();
  const { setMode } = useMode();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.h1}>Account</Text>
      <Card>
        {session ? (
          <>
            <Text style={styles.label}>Signed in as</Text>
            <Text style={styles.muted}>{session.user.email}</Text>
            <Button title="Log out" variant="secondary" onPress={() => supabase.auth.signOut()} />
            <Pressable onPress={() => Linking.openURL(DELETE_ACCOUNT_URL)} accessibilityRole="button">
              <Text style={{ color: colors.danger, fontWeight: "600", textAlign: "center", paddingVertical: 6 }}>Delete my account</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.label}>Sign in to see owners' numbers</Text>
            <Text style={styles.muted}>Browsing and saving homes works without an account.</Text>
            <Button title="Sign in or sign up" icon="log-in-outline" onPress={signIn} />
          </>
        )}
      </Card>
      <Card>
        <Text style={styles.label}>Own a property?</Text>
        <Text style={styles.muted}>Post it free on Brix4 and get calls from buyers and tenants directly.</Text>
        <Button title="Post property free" icon="add-circle-outline" variant="secondary" onPress={() => openWeb("https://brix4.com/post-property")} />
      </Card>
      <Card>
        <Text style={styles.label}>Are you an agent or broker?</Text>
        <Text style={styles.muted}>Switch to the Brix4 CRM for leads, follow-ups and listings.</Text>
        <Button title="Switch to agent app" icon="briefcase-outline" variant="secondary" onPress={() => setMode("agent")} />
      </Card>
      <Pressable onPress={() => openWeb("https://brix4.com/privacy")} accessibilityRole="link">
        <Text style={[styles.muted, { textAlign: "center", textDecorationLine: "underline" }]}>Privacy policy</Text>
      </Pressable>
    </ScrollView>
  );
}
