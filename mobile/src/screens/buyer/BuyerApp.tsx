import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { LinkGroup, LinkRow } from "../../components/LinkRows";
import { ListingCard } from "../../components/ListingCard";
import { NotificationBell } from "../../components/NotificationBell";
import { Avatar, Button, Card, Icon, colors, styles, type IconName } from "../../components/ui";
import { askToDeleteAccount, emailHelp, rateApp, shareApp } from "../../lib/app-links";
import { getCompare, getSearches, pushSavedChange, recordViewed, setCompare, shouldAskDetails, syncShortlist, type SavedSearch } from "../../lib/buyer";
import { fullFilters, searchLabel, toggleCompare } from "../../lib/buyer-logic";
import { getProfileCard } from "../../lib/data";
import { useMode } from "../../lib/mode";
import { getSaved, listingsByIds, toggleSaved, type Listing } from "../../lib/portal";
import { useSession } from "../../lib/session";
import { InboxProvider } from "../../lib/inbox";
import { signOut, usePushTarget } from "../../lib/push";
import type { PushTarget } from "../../lib/push-target";
import { findListingChat, startChat } from "../../lib/tools";
import { useNavigation } from "../../lib/useBack";
import { openWeb } from "../../lib/web";
import { LoginScreen } from "../LoginScreen";
import { ProfileScreen } from "../ProfileScreen";
import { InboxScreen } from "../InboxScreen";
import { ChatScreen, NewChatScreen } from "../tools/MessagesScreen";
import {
  BuyerMessagesScreen,
  BuyerNotificationsScreen,
  DetailsScreen,
  EmiScreen,
  EnquiriesScreen,
  MyPostsScreen,
  MyVisitsScreen,
  RecentScreen,
  SearchResultsScreen,
  SearchesScreen
} from "./AccountScreens";
import { AreaScreen } from "./AreaScreen";
import { CompareScreen } from "./CompareScreen";
import { EstimateScreen } from "./EstimateScreen";
import { ListingScreen } from "./ListingScreen";
import { PostPropertyScreen } from "./PostPropertyScreen";
import { SearchScreen } from "./SearchScreen";

type Tab = "search" | "saved" | "account";
/** Account pages that show the signed-in user's own data. */
type PrivatePage = "profile" | "enquiries" | "visits" | "searches" | "messages" | "posts" | "post" | "compare" | "notifications" | "inbox";
type Route =
  | { name: "listing"; id: string }
  | { name: "chat"; id: string }
  | { name: "newChat"; id: string; title: string; details: { name: string; phone: string } }
  | { name: "results"; search: Pick<SavedSearch, "label" | "filters"> }
  | { name: "area"; city: string; locality: string | null }
  | { name: "login"; then?: PrivatePage }
  | { name: "recent" | "emi" | "estimate" | "details" | PrivatePage };

const TABS: { key: Tab; label: string; icon: IconName; activeIcon: IconName }[] = [
  { key: "search", label: "Search", icon: "search-outline", activeIcon: "search" },
  { key: "saved", label: "Saved", icon: "heart-outline", activeIcon: "heart" },
  { key: "account", label: "Account", icon: "person-circle-outline", activeIcon: "person-circle" }
];

/** The app for home seekers: the brix4.com search, a shortlist, and an optional account. */
export function BuyerApp() {
  const { session, loading } = useSession();
  const userId = session?.user.id;
  const { tab, setTab, setStack, top, push, back } = useNavigation<Tab, Route>("search");
  const [saved, setSaved] = useState<string[]>([]);
  const [profileKey, setProfileKey] = useState(0);
  const [compare, setCompareIds] = useState<string[]>([]);
  useEffect(() => {
    getCompare().then(setCompareIds).catch(() => {});
  }, []);
  const changeCompare = (ids: string[]) => {
    setCompareIds(ids);
    setCompare(ids).catch(() => {});
  };
  const flipCompare = (id: string) => {
    const next = toggleCompare(compare, id);
    if (next) changeCompare(next);
    else Alert.alert("Four homes already", "Remove one from Compare homes first.", [{ text: "OK" }, { text: "Compare homes", onPress: () => push({ name: "compare" }) }]);
  };

  // Signed in, the phone's shortlist and the account's are kept the same (also with brix4.com).
  useEffect(() => {
    let cancelled = false;
    (userId ? syncShortlist(userId) : getSaved()).then((ids) => !cancelled && setSaved(ids)).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Signing in replaces the sign-in page with the page the user was heading for, if any.
  // The first time, the name and number page opens on top of it.
  const signingIn = useRef(false);
  useEffect(() => {
    signingIn.current = top?.name === "login";
  }, [top]);
  useEffect(() => {
    if (userId && signingIn.current)
      shouldAskDetails(userId)
        .then((ask) => ask && setStack((s) => [...s, { name: "details" }]))
        .catch(() => {});
    if (userId) setStack((s) => s.flatMap((r): Route[] => (r.name !== "login" ? [r] : r.then ? [{ name: r.then }] : [])));
  }, [userId, setStack]);

  const toggle = useCallback(
    async (id: string) => {
      const nowSaved = await toggleSaved(id);
      setSaved((s) => (nowSaved ? [id, ...s] : s.filter((x) => x !== id)));
      pushSavedChange(userId, id, nowSaved).catch(() => {});
    },
    [userId]
  );
  const openListing = useCallback(
    (id: string) => {
      setStack((s) => [...s, { name: "listing", id }]);
      recordViewed(id).catch(() => {});
    },
    [setStack]
  );
  const signIn = () => push({ name: "login" });
  const openArea = (city: string, locality: string | null) => push({ name: "area", city, locality });
  const openPrivate = (name: PrivatePage) => push(session ? { name } : { name: "login", then: name });

  const openTarget = (t: PushTarget) => {
    if (t.mode !== "buyer") return false;
    if (t.name === "web") openWeb(t.link);
    else if (t.name === "posts") openPrivate("posts");
    else if (t.name === "chat") push(session ? { name: "chat", id: t.id } : { name: "login", then: "messages" });
    else if (!session) push({ name: "login", then: "searches" });
    else {
      // The saved search itself, or the list of them if it was removed since.
      getSearches()
        .then((list) => list.find((s) => s.query === t.query))
        .catch(() => undefined)
        .then((search) => push(search ? { name: "results", search } : { name: "searches" }));
    }
    return true;
  };
  usePushTarget(!loading, openTarget);
  const openInbox = useCallback(() => setStack((s) => [...s, { name: "inbox" }]), [setStack]);

  if (top?.name === "login") return <LoginScreen audience="buyer" onBack={back} />;

  const list = { openListing, saved, toggleSave: toggle };
  const page = !top ? null : top.name === "listing" ? (
    <ListingScreen key={top.id} id={top.id} saved={saved.includes(top.id)} toggleSave={() => toggle(top.id)} signIn={signIn} askDetails={() => push({ name: "details" })} compare={compare} toggleCompare={() => flipCompare(top.id)} openCompare={() => push({ name: "compare" })} openArea={openArea} openChat={(l, details) => push({ name: "newChat", ...l, details })} openListing={openListing} />
  ) : top.name === "details" ? (
    <DetailsScreen done={back} />
  ) : top.name === "results" ? (
    <SearchResultsScreen label={top.search.label} filters={top.search.filters} {...list} />
  ) : top.name === "area" ? (
    <AreaScreen
      key={`${top.city}/${top.locality}`}
      city={top.city}
      locality={top.locality}
      openArea={openArea}
      openHomes={(kind) => {
        const filters = fullFilters({ kind, city: top.city, locality: top.locality });
        push({ name: "results", search: { label: searchLabel(filters), filters } });
      }}
      signIn={signIn}
    />
  ) : top.name === "compare" ? (
    <CompareScreen ids={compare} toggle={flipCompare} clear={() => changeCompare([])} openListing={openListing} />
  ) : top.name === "post" ? (
    <PostPropertyScreen onPosted={() => setStack((s) => [...s.filter((r) => r.name !== "post" && r.name !== "posts"), { name: "posts" }])} />
  ) : top.name === "recent" ? (
    <RecentScreen {...list} />
  ) : top.name === "emi" ? (
    <EmiScreen />
  ) : top.name === "estimate" ? (
    <EstimateScreen post={() => openPrivate("post")} />
  ) : top.name === "chat" ? (
    <ChatScreen key={top.id} id={top.id} openListing={openListing} />
  ) : top.name === "newChat" ? (
    <NewChatScreen
      key={top.id}
      title={top.title}
      hint="Ask about this property. The reply comes here, and you get a notification."
      find={() => findListingChat(userId ?? "", top.id)}
      send={(body) => startChat(top.id, top.details, body)}
      onStarted={(id) => setStack((s) => [...s.filter((r) => r.name !== "newChat"), { name: "chat", id }])}
    />
  ) : top.name === "inbox" ? (
    <InboxScreen side="buyer" open={openTarget} openSettings={() => push({ name: "notifications" })} />
  ) : top.name === "enquiries" ? (
    <EnquiriesScreen openListing={openListing} />
  ) : top.name === "visits" ? (
    <MyVisitsScreen openListing={openListing} />
  ) : top.name === "searches" ? (
    <SearchesScreen openSearch={(search) => push({ name: "results", search })} />
  ) : top.name === "messages" ? (
    <BuyerMessagesScreen openChat={(id) => push({ name: "chat", id })} />
  ) : top.name === "posts" ? (
    <MyPostsScreen openListing={openListing} post={() => push({ name: "post" })} />
  ) : top.name === "notifications" ? (
    <BuyerNotificationsScreen />
  ) : (
    <ProfileScreen
      agent={false}
      onPhotoChanged={() => setProfileKey((k) => k + 1)}
      onSaved={() => {
        setProfileKey((k) => k + 1);
        back();
      }}
    />
  );

  return (
    <InboxProvider side="buyer" openInbox={openInbox}>
      {page ? (
        <View style={{ flex: 1 }}>
          <Pressable onPress={back} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 4, padding: 12 }}>
            <Icon name="chevron-back" color={colors.brand} />
            <Text style={{ color: colors.brand, fontWeight: "600", fontSize: 15 }}>Back</Text>
          </Pressable>
          {page}
        </View>
      ) : null}
      <View style={{ flex: 1, display: page ? "none" : "flex" }}>
        <View style={{ flex: 1 }}>
          <View style={{ flex: 1, display: tab === "search" ? "flex" : "none" }}>
            <SearchScreen openListing={openListing} saved={saved} toggleSave={toggle} signIn={signIn} openArea={openArea} />
          </View>
          {tab === "saved" ? <SavedScreen ids={saved} openListing={openListing} toggleSave={toggle} /> : null}
          {tab === "account" ? (
            <BuyerAccount signIn={signIn} openPrivate={openPrivate} openRecent={() => push({ name: "recent" })} openEmi={() => push({ name: "emi" })} openEstimate={() => push({ name: "estimate" })} goToSaved={() => setTab("saved")} profileKey={profileKey} />
          ) : null}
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
    </InboxProvider>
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
      ListHeaderComponent={
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={styles.h1}>Saved homes</Text>
          <NotificationBell />
        </View>
      }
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

function BuyerAccount({
  signIn,
  openPrivate,
  openRecent,
  openEmi,
  openEstimate,
  goToSaved,
  profileKey
}: {
  signIn: () => void;
  openPrivate: (page: PrivatePage) => void;
  openRecent: () => void;
  openEmi: () => void;
  openEstimate: () => void;
  goToSaved: () => void;
  profileKey: number;
}) {
  const { session } = useSession();
  const { setMode } = useMode();
  const [card, setCard] = useState<{ name: string | null; avatarUrl: string | null } | null>(null);
  const userId = session?.user.id;
  useEffect(() => {
    if (userId) getProfileCard(userId).then(setCard).catch(() => {});
    else setCard(null);
  }, [userId, profileKey]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={styles.h1}>Account</Text>
        <NotificationBell />
      </View>
      {session ? (
        <Pressable
          onPress={() => openPrivate("profile")}
          accessibilityRole="button"
          accessibilityLabel="Edit your profile"
          style={({ pressed }) => [styles.card, { flexDirection: "row", alignItems: "center", gap: 14 }, pressed && { opacity: 0.85 }]}
        >
          <Avatar name={card?.name || session.user.email} url={card?.avatarUrl} size={52} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.rowTitle}>{card?.name || "Add your name"}</Text>
            <Text style={styles.rowSub} numberOfLines={1}>{session.user.email}</Text>
          </View>
          <Text style={{ color: colors.brand, fontWeight: "600" }}>Edit</Text>
        </Pressable>
      ) : (
        <Card>
          <Text style={styles.label}>Sign in to open properties</Text>
          <Text style={styles.muted}>See all photos, details and phone numbers, and keep your enquiries and saved homes together. Searching works without an account.</Text>
          <Button title="Sign in or sign up" icon="log-in-outline" onPress={signIn} />
        </Card>
      )}

      <LinkGroup title="My home search">
        <LinkRow icon="mail-outline" label="My enquiries" onPress={() => openPrivate("enquiries")} />
        <LinkRow icon="calendar-outline" label="My site visits" onPress={() => openPrivate("visits")} />
        <LinkRow icon="chatbubbles-outline" label="Messages" onPress={() => openPrivate("messages")} />
        <LinkRow icon="bookmark-outline" label="Saved searches and alerts" onPress={() => openPrivate("searches")} />
        <LinkRow icon="heart-outline" label="Saved homes" onPress={goToSaved} />
        <LinkRow icon="git-compare-outline" label="Compare homes" onPress={() => openPrivate("compare")} />
        <LinkRow icon="time-outline" label="Recently viewed" onPress={openRecent} />
        <LinkRow icon="calculator-outline" label="EMI calculator" onPress={openEmi} last />
      </LinkGroup>

      <LinkGroup title="My property">
        <LinkRow icon="home-outline" label="My posted properties" onPress={() => openPrivate("posts")} />
        <LinkRow icon="pricetag-outline" label="What is my home worth?" sub="A range from similar homes on Brix4" onPress={openEstimate} />
        <LinkRow icon="add-circle-outline" label="Post property free" sub="Get calls from buyers and tenants directly" onPress={() => openPrivate("post")} last />
      </LinkGroup>

      <LinkGroup title="Settings and help">
        <LinkRow icon="notifications-outline" label="Notification settings" onPress={() => openPrivate("notifications")} />
        <LinkRow icon="briefcase-outline" label="Switch to agent app" sub="CRM for agents and brokers" onPress={() => setMode("agent")} />
        <LinkRow icon="help-circle-outline" label="Help and feedback" onPress={emailHelp} />
        <LinkRow icon="star-outline" label="Rate the app" onPress={rateApp} />
        <LinkRow icon="share-social-outline" label="Share the app" onPress={shareApp} />
        <LinkRow icon="document-text-outline" label="Terms of use" onPress={() => openWeb("https://brix4.com/terms")} />
        <LinkRow icon="shield-checkmark-outline" label="Privacy policy" onPress={() => openWeb("https://brix4.com/privacy")} last={!session} />
        {session ? <LinkRow icon="trash-outline" label="Delete my account" danger onPress={askToDeleteAccount} last /> : null}
      </LinkGroup>

      {session ? <Button title="Log out" icon="log-out-outline" variant="secondary" onPress={signOut} /> : null}
    </ScrollView>
  );
}
