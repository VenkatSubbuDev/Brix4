import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, FlatList, Linking, Pressable, RefreshControl, ScrollView, Switch, Text, View } from "react-native";
import { FormScroll } from "../../components/FormScroll";
import { AvailabilityButtons } from "../../components/Availability";
import { PushOffer, PushSwitch } from "../../components/PushSettings";
import { ListingCard, listingPrice } from "../../components/ListingCard";
import { Avatar, Button, Card, ErrorText, Field, Icon, colors, openWhatsApp, styles, type IconName } from "../../components/ui";
import {
  clearRecent,
  getContactDetails,
  getEnquiries,
  getOwnerPosts,
  getRecent,
  getSearches,
  removeSearch,
  runSearch,
  saveContactDetails,
  setSearchAlerts,
  type Enquiry,
  type SavedSearch
} from "../../lib/buyer";
import { splitVisits, type SearchFilters } from "../../lib/buyer-logic";
import { listingsByIds, type Listing } from "../../lib/portal";
import { availabilityState, emi, formatDate, formatDateTime, formatINR, formatPhone, parseIndianAmount, phoneDigits, propertyLabel } from "../../lib/shared";
import { useSession } from "../../lib/session";
import { buyerConversations, getEnquiryEmails, setEnquiryEmails, unreadForBuyer } from "../../lib/tools";
import { openWeb } from "../../lib/web";
import { TextLink, ToolHeader } from "../tools/common";

type OpenListing = (id: string) => void;

/** Loads once, reloads on pull, keeps the last error. */
function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const reload = useCallback(async () => {
    try {
      setData(await load());
      setError(null);
    } catch (e) {
      setError((e as Error).message || "Couldn't load. Pull down to try again.");
    }
  }, [load]);
  useEffect(() => {
    reload();
  }, [reload]);
  const refresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };
  return { data, setData, error, setError, reload, control: <RefreshControl refreshing={refreshing} onRefresh={refresh} /> };
}

function Page({ title, sub, right, error, loading, control, children }: { title: string; sub?: string; right?: ReactNode; error?: string | null; loading?: boolean; control?: React.ComponentProps<typeof ScrollView>["refreshControl"]; children?: ReactNode }) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} refreshControl={control}>
      <ToolHeader title={title} sub={sub} right={right} />
      <ErrorText message={error} />
      {loading && !error ? <ActivityIndicator style={{ marginTop: 24 }} color={colors.brand} /> : children}
    </ScrollView>
  );
}

function Empty({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={{ alignItems: "center", padding: 32, gap: 8 }}>
      <Icon name={icon} size={40} color={colors.muted} />
      <Text style={[styles.muted, { textAlign: "center" }]}>{text}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Enquiries and visits
// ---------------------------------------------------------------------------

function EnquiryCard({ e, openListing }: { e: Enquiry; openListing: OpenListing }) {
  const call = phoneDigits(e.agency_phone);
  return (
    <Card>
      <Pressable disabled={!e.property_id} onPress={() => openListing(e.property_id!)} accessibilityRole={e.property_id ? "link" : undefined} style={{ gap: 2 }}>
        <Text style={[styles.rowTitle, e.property_id ? { color: colors.brand } : null]}>{e.title}</Text>
        <Text style={styles.rowSub}>
          {e.agency_name} · sent {formatDate(e.created_at)}
        </Text>
        {e.visit_at ? <Text style={{ color: "#047857", fontWeight: "600", fontSize: 13 }}>Visit requested for {formatDateTime(e.visit_at)}</Text> : null}
        {e.message ? <Text style={styles.rowSub}>“{e.message}”</Text> : null}
      </Pressable>
      {call || e.agency_whatsapp ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          {call ? (
            <View style={{ flex: 1 }}>
              <Button title="Call" icon="call" variant="secondary" onPress={() => Linking.openURL(`tel:+${call}`)} />
            </View>
          ) : null}
          {e.agency_whatsapp ? (
            <View style={{ flex: 1 }}>
              <Button title="WhatsApp" icon="logo-whatsapp" variant="whatsapp" onPress={() => openWhatsApp(e.agency_whatsapp, `Hi ${e.agency_name}, I enquired about "${e.title}" on Brix4.`)} />
            </View>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

export function EnquiriesScreen({ openListing }: { openListing: OpenListing }) {
  const { data, error, control } = useLoad(getEnquiries);
  return (
    <Page title="My enquiries" sub="Homes you asked about while signed in." error={error} loading={!data} control={control}>
      {data?.length ? data.map((e) => <EnquiryCard key={e.id} e={e} openListing={openListing} />) : <Empty icon="mail-outline" text="No enquiries yet. Open a home and ask the owner or agent to call you back." />}
    </Page>
  );
}

export function MyVisitsScreen({ openListing }: { openListing: OpenListing }) {
  const { data, error, control } = useLoad(getEnquiries);
  const { upcoming, past } = splitVisits(data ?? []);
  return (
    <Page title="My site visits" sub="Times you requested. Call the owner or agent to confirm or change one." error={error} loading={!data} control={control}>
      {!upcoming.length && !past.length ? <Empty icon="calendar-outline" text="No site visits yet. Open a home and pick a day and time." /> : null}
      {upcoming.length ? <Text style={styles.sectionTitle}>Coming up</Text> : null}
      {upcoming.map((e) => <EnquiryCard key={e.id} e={e} openListing={openListing} />)}
      {past.length ? <Text style={styles.sectionTitle}>Past</Text> : null}
      {past.map((e) => <EnquiryCard key={e.id} e={e} openListing={openListing} />)}
    </Page>
  );
}

// ---------------------------------------------------------------------------
// Saved searches
// ---------------------------------------------------------------------------

function AlertSwitches({ searches, onChange, onError, open, remove }: { searches: SavedSearch[]; onChange: (s: SavedSearch[]) => void; onError: (m: string) => void; open?: (s: SavedSearch) => void; remove?: (s: SavedSearch) => void }) {
  async function toggle(s: SavedSearch, alerts: boolean) {
    const set = (v: boolean) => onChange(searches.map((x) => (x.id === s.id ? { ...x, alerts: v } : x)));
    set(alerts);
    try {
      await setSearchAlerts(s.id, alerts);
    } catch {
      set(!alerts);
      onError("Couldn't change that alert. Try again.");
    }
  }
  return searches.map((s) => (
    <Card key={s.id}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Pressable disabled={!open} onPress={() => open?.(s)} accessibilityRole={open ? "link" : undefined} style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.rowTitle, open ? { color: colors.brand } : null]}>{s.label}</Text>
          <Text style={styles.rowSub}>Daily alerts {s.alerts ? "on" : "off"}</Text>
        </Pressable>
        <Switch value={s.alerts} onValueChange={(v) => toggle(s, v)} trackColor={{ true: colors.brand }} accessibilityLabel={`Daily alerts for ${s.label}`} />
      </View>
      {remove ? <TextLink title="Remove" danger onPress={() => remove(s)} /> : null}
    </Card>
  ));
}

export function SearchesScreen({ openSearch }: { openSearch: (s: SavedSearch) => void }) {
  const { data, setData, error, setError, control } = useLoad(getSearches);
  const remove = (s: SavedSearch) =>
    Alert.alert("Remove this search?", s.label, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () =>
          removeSearch(s.id)
            .then(() => setData((d) => (d ?? []).filter((x) => x.id !== s.id)))
            .catch(() => setError("Couldn't remove that search. Try again."))
      }
    ]);
  return (
    <Page title="Saved searches" sub="Tap one to see its homes now. The switch turns its daily alerts on or off." error={error} loading={!data} control={control}>
      {data?.length ? <PushOffer text="Get a notification on this phone when new homes match your searches?" /> : null}
      {data?.length ? (
        <AlertSwitches searches={data} onChange={setData} onError={setError} open={openSearch} remove={remove} />
      ) : (
        <Empty icon="notifications-outline" text="No saved searches yet. Set your filters in Search and tap Save this search." />
      )}
    </Page>
  );
}

function ListingList({ title, sub, right, listings, openListing, saved, toggleSave, empty, error }: { title: string; sub?: string; right?: ReactNode; listings: Listing[] | null; openListing: OpenListing; saved: string[]; toggleSave: (id: string) => void; empty: { icon: IconName; text: string }; error?: string | null }) {
  return (
    <FlatList
      style={styles.screen}
      data={listings ?? []}
      keyExtractor={(l) => l.id}
      contentContainerStyle={{ padding: 16, gap: 12 }}
      ListHeaderComponent={
        <View style={{ gap: 8 }}>
          <ToolHeader title={title} sub={sub} right={right} />
          <ErrorText message={error} />
        </View>
      }
      renderItem={({ item }) => <ListingCard listing={item} onPress={() => openListing(item.id)} saved={saved.includes(item.id)} onToggleSave={() => toggleSave(item.id)} />}
      ListEmptyComponent={error ? undefined : listings ? <Empty {...empty} /> : <ActivityIndicator style={{ marginTop: 24 }} color={colors.brand} />}
    />
  );
}

type ListProps = { openListing: OpenListing; saved: string[]; toggleSave: (id: string) => void };

export function SearchResultsScreen({ label, filters, ...list }: ListProps & { label: string; filters: Partial<SearchFilters> }) {
  const [result, setResult] = useState<{ listings: Listing[]; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    runSearch(filters)
      .then(setResult)
      .catch((e: Error) => setError(e.message));
  }, [filters]);
  const shown = result?.listings.length ?? 0;
  const sub = result && shown ? (result.total > shown ? `Newest ${shown} of ${result.total} homes` : `${shown} ${shown === 1 ? "home" : "homes"}`) : undefined;
  return <ListingList title={label} sub={sub} listings={result?.listings ?? null} error={error} empty={{ icon: "home-outline", text: "No homes match this search right now." }} {...list} />;
}

export function RecentScreen(list: ListProps) {
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getRecent()
      .then(listingsByIds)
      .then(setListings)
      .catch((e: Error) => setError(e.message));
  }, []);
  return (
    <ListingList
      title="Recently viewed"
      sub="Kept on this phone only. Homes that are no longer listed are left out."
      right={listings?.length ? <TextLink title="Clear" onPress={() => clearRecent().then(() => setListings([]))} /> : undefined}
      listings={listings}
      error={error}
      empty={{ icon: "time-outline", text: "Homes you open show up here." }}
      {...list}
    />
  );
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

export function BuyerMessagesScreen({ openChat }: { openChat: (id: string) => void }) {
  const { session } = useSession();
  const userId = session?.user.id;
  const load = useCallback(async () => (userId ? buyerConversations(userId) : []), [userId]);
  const { data, error, control } = useLoad(load);
  return (
    <Page title="Messages" sub="Your chats with owners and agents." error={error} loading={!data} control={control}>
      {data?.length ? (
        <View style={[styles.card, { padding: 0, gap: 0, overflow: "hidden" }]}>
          {data.map((c) => {
            const name = c.organizations?.name ?? "Agent";
            const unread = unreadForBuyer(c);
            return (
              <Pressable key={c.id} onPress={() => openChat(c.id)} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
                <Avatar name={name} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.rowTitle, unread && { fontWeight: "800" }]} numberOfLines={1}>{name}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>{c.title}</Text>
                </View>
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <Text style={[styles.rowSub, { fontSize: 11 }]}>{formatDateTime(c.last_message_at)}</Text>
                  {unread ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} accessibilityLabel="Unread" /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Empty icon="chatbubbles-outline" text="No messages yet. Start a chat from a home's page on brix4.com and it continues here." />
      )}
    </Page>
  );
}

// ---------------------------------------------------------------------------
// Properties I posted
// ---------------------------------------------------------------------------

export function MyPostsScreen({ openListing, post }: { openListing: OpenListing; post: () => void }) {
  const { session } = useSession();
  const userId = session?.user.id;
  const load = useCallback(async () => ({ posts: userId ? await getOwnerPosts(userId) : null }), [userId]);
  const { data, error, reload, control } = useLoad(load);
  const posts = data?.posts;
  return (
    <Page title="My posted properties" sub="Properties you posted on Brix4 as the owner, and who asked about them." error={error} loading={!data} control={control}>
      {posts?.listings.length ? (
        posts.listings.map((l) => {
          const live = l.is_public && l.status === "available";
          const asked = posts.enquiries.filter((e) => e.property_id === l.id).length;
          return (
            <Card key={l.id}>
              <Pressable disabled={!live} onPress={() => openListing(l.id)} accessibilityRole={live ? "link" : undefined} style={{ gap: 2 }}>
                <Text style={[styles.rowTitle, live ? { color: colors.brand } : null]}>{l.title}</Text>
                <Text style={styles.rowSub}>{listingPrice(l)} · {[l.locality, l.city].filter(Boolean).join(", ")}</Text>
                <Text style={styles.rowSub}>
                  {availabilityState(l).label} · {asked} {asked === 1 ? "enquiry" : "enquiries"}
                </Text>
              </Pressable>
              <AvailabilityButtons orgId={posts.orgId} id={l.id} listing={l} onChanged={reload} limitHint="Take another listing off brix4.com first." />
            </Card>
          );
        })
      ) : (
        <Empty icon="home-outline" text="You haven't posted a property with this account yet. Posting is free." />
      )}
      {posts?.enquiries.length ? <Text style={styles.sectionTitle}>Enquiries</Text> : null}
      {posts?.enquiries.map((e) => {
        const call = phoneDigits(e.phone);
        return (
          <Card key={e.id}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.rowTitle}>{e.full_name}</Text>
                <Text style={styles.rowSub}>{[formatPhone(e.phone), formatDate(e.created_at)].filter(Boolean).join(" · ")}</Text>
                <Text style={styles.rowSub} numberOfLines={1}>{posts.listings.find((l) => l.id === e.property_id)?.title ?? ""}</Text>
              </View>
              {call ? <Button title="Call" icon="call" variant="secondary" onPress={() => Linking.openURL(`tel:+${call}`)} /> : null}
            </View>
          </Card>
        );
      })}
      <Button title="Post property free" icon="add" onPress={post} />
      {posts?.listings.length ? <Button title="Edit on brix4.com" icon="open-outline" variant="secondary" onPress={() => openWeb("https://brix4.com/my-listings")} /> : null}
    </Page>
  );
}

// ---------------------------------------------------------------------------
// Notification settings
// ---------------------------------------------------------------------------

export function BuyerNotificationsScreen() {
  const { session } = useSession();
  const userId = session?.user.id;
  const load = useCallback(async () => {
    const [searches, posts, enquiryEmails] = await Promise.all([getSearches(), userId ? getOwnerPosts(userId) : null, userId ? getEnquiryEmails(userId) : true]);
    return { searches, isOwner: !!posts, enquiryEmails };
  }, [userId]);
  const { data, setData, error, setError, control } = useLoad(load);

  async function toggleEnquiries(on: boolean) {
    if (!data || !userId) return;
    setData({ ...data, enquiryEmails: on });
    try {
      await setEnquiryEmails(userId, on);
    } catch {
      setData({ ...data, enquiryEmails: !on });
      setError("Couldn't save that. Try again.");
    }
  }

  return (
    <Page title="Notification settings" sub={`Emails go to ${session?.user.email ?? "your account"}.`} error={error} loading={!data} control={control}>
      {data ? (
        <>
          <PushSwitch about="New homes for your saved searches, replies, and enquiries on your properties." />
          {data.isOwner ? (
            <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.rowTitle}>Enquiries on my properties</Text>
                <Text style={styles.rowSub}>An email for each new enquiry.</Text>
              </View>
              <Switch value={data.enquiryEmails} onValueChange={toggleEnquiries} trackColor={{ true: colors.brand }} accessibilityLabel="Email me about enquiries on my properties" />
            </Card>
          ) : null}
          <Text style={styles.sectionTitle}>New homes for my saved searches</Text>
          {data.searches.length ? (
            <AlertSwitches searches={data.searches} onChange={(searches) => setData({ ...data, searches })} onError={setError} />
          ) : (
            <Text style={styles.muted}>Save a search first, then choose its alerts here.</Text>
          )}
        </>
      ) : null}
    </Page>
  );
}

// ---------------------------------------------------------------------------
// Name and mobile number, asked once after the first sign-in
// ---------------------------------------------------------------------------

export function DetailsScreen({ done }: { done: () => void }) {
  const { session } = useSession();
  const userId = session?.user.id;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!userId) return;
    getContactDetails(userId)
      .then((d) => {
        setName((n) => n || d.name);
        setPhone((n) => n || d.phone);
      })
      .catch(() => {});
  }, [userId]);

  async function save() {
    if (!userId) return;
    setSaving(true);
    const err = await saveContactDetails(userId, { name, phone });
    setSaving(false);
    if (err) setError(err);
    else done();
  }

  return (
    <FormScroll style={styles.screen} contentContainerStyle={styles.content}>
      <ToolHeader title="Your name and number" sub="Owners and agents get these only when you contact them, so they can call you back." />
      <Card>
        <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" autoCapitalize="words" placeholder="First and last name" />
        <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="10-digit mobile number" />
        <ErrorText message={error} />
        <Button title="Save and continue" onPress={save} loading={saving} />
      </Card>
      <Button title="Skip for now" variant="secondary" onPress={done} />
    </FormScroll>
  );
}

// ---------------------------------------------------------------------------
// EMI calculator
// ---------------------------------------------------------------------------

export function EmiScreen() {
  const [price, setPrice] = useState("");
  const [down, setDown] = useState("20");
  const [rate, setRate] = useState("8.5");
  const [years, setYears] = useState("20");
  const amount = parseIndianAmount(price);
  const [d, r, y] = [Number(down), Number(rate), Number(years)];
  const problem =
    price.trim() && !amount ? "Type the price like 85 L, 1.2 Cr or 8500000."
    : !(d >= 0 && d < 100) || !down.trim() ? "Down payment must be from 0 to 99%."
    : !(r >= 0 && r <= 30) || !rate.trim() ? "Interest rate must be from 0 to 30%."
    : !(y >= 1 && y <= 40) ? "Loan years must be from 1 to 40."
    : null;
  const loan = amount && !problem ? Math.round(amount * (1 - d / 100)) : 0;
  const monthly = emi(loan, r, y);
  return (
    <FormScroll style={styles.screen} contentContainerStyle={styles.content}>
      <ToolHeader title="EMI calculator" sub="What a home loan would cost each month." />
      <Card>
        <Field label="Home price" placeholder="e.g. 85 L or 1.2 Cr" value={price} onChangeText={setPrice} autoCapitalize="none" />
        <Field label="Down payment (%)" value={down} onChangeText={setDown} keyboardType="decimal-pad" />
        <Field label="Interest rate (% a year)" value={rate} onChangeText={setRate} keyboardType="decimal-pad" hint="An example rate. Ask your bank for yours." />
        <Field label="Loan years" value={years} onChangeText={setYears} keyboardType="decimal-pad" />
        <ErrorText message={problem} />
      </Card>
      {loan > 0 ? (
        <Card>
          <Text style={styles.muted}>Monthly EMI</Text>
          <Text style={{ fontSize: 28, fontWeight: "700", color: colors.foreground }}>₹{Math.round(monthly).toLocaleString("en-IN")}</Text>
          <Text style={styles.rowSub}>
            Loan {formatINR(loan)} · total interest {formatINR(Math.max(0, Math.round(monthly * Math.round(y * 12) - loan)))}
          </Text>
        </Card>
      ) : null}
      <Text style={[styles.muted, { fontSize: 12 }]}>An estimate. Your bank&apos;s rate and charges decide the real EMI.</Text>
    </FormScroll>
  );
}
