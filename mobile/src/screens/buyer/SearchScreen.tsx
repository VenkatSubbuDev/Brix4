import * as Location from "expo-location";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { AdCard } from "../../components/AdCard";
import { ListingCard } from "../../components/ListingCard";
import { MicButton } from "../../components/MicButton";
import { NotificationBell } from "../../components/NotificationBell";
import { ErrorText, Icon, SearchBox, colors, styles } from "../../components/ui";
import { sponsoredFor, type SponsoredAd } from "../../lib/ads";
import { saveSearch } from "../../lib/buyer";
import { MAX_BUDGETS, searchLabel, searchTab, type AppSearch } from "../../lib/buyer-logic";
import { getCities, searchListings, type Listing } from "../../lib/portal";
import { useSession } from "../../lib/session";
import { MOVE_IN, ROOM_SHARING, canonicalCity, formatINR, propertyLabel, typePlural } from "../../lib/shared";

const BHK = [1, 2, 3, 4];
const TYPES = { rent: ["apartment", "independent_house", "villa", "commercial_office", "commercial_shop"], sale: ["apartment", "independent_house", "villa", "plot"] };
const TABS = [["rent", "Rent"], ["sale", "Buy"], ["pg", "PG / rooms"]] as const;

/** Home seekers' main screen: Rent / Buy / PG, city, "Near me", type, budget, and the results. */
export function SearchScreen({
  openListing,
  saved,
  toggleSave,
  signIn,
  openArea
}: {
  openListing: (id: string) => void;
  saved: string[];
  toggleSave: (id: string) => void;
  signIn: () => void;
  openArea: (city: string, locality: string | null) => void;
}) {
  const { session } = useSession();
  const [filters, setFilters] = useState<AppSearch>(searchTab("rent", { city: null, q: null }));
  const tab = filters.type === "shared_living" ? "pg" : filters.kind === "sale" ? "sale" : "rent";
  const flip = <K extends keyof AppSearch>(key: K, value: AppSearch[K], off: AppSearch[K]) => setFilters((f) => ({ ...f, [key]: f[key] === value ? off : value }));
  const [query, setQuery] = useState("");
  const [cities, setCities] = useState<{ city: string; listings: number }[]>([]);
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [ad, setAd] = useState<SponsoredAd | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    getCities().then(setCities).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await searchListings(filters, 0);
      setListings(r.listings);
      setTotal(r.total);
      setPage(0);
    } catch (e) {
      setError((e as Error).message);
      setListings([]);
    }
  }, [filters]);

  useEffect(() => {
    setListings(null);
    load();
  }, [load]);

  useEffect(() => {
    let current = true;
    setAd(null);
    sponsoredFor(filters).then((a) => current && setAd(a));
    return () => {
      current = false;
    };
  }, [filters]);

  async function more() {
    if (loadingMore || !listings || listings.length >= total) return;
    setLoadingMore(true);
    try {
      const r = await searchListings(filters, page + 1);
      setListings((l) => [...(l ?? []), ...r.listings]);
      setPage((p) => p + 1);
    } catch {
      // keep what we have; pull to refresh retries
    }
    setLoadingMore(false);
  }

  /** Uses the phone's location (asked only when tapped) to pick the nearest city we have homes in. */
  async function nearMe() {
    setNote(null);
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        setNote("Allow location to see homes near you, or pick a city.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const [place] = await Location.reverseGeocodeAsync(pos.coords);
      const raw = place?.city || place?.subregion || place?.district || "";
      const city = raw ? canonicalCity(raw) : "";
      const match = cities.find((c) => c.city.toLowerCase() === city.toLowerCase());
      if (match) setFilters((f) => ({ ...f, city: match.city }));
      else setNote(city ? `No homes listed in ${city} yet. Showing all cities.` : "Couldn't tell which city you're in. Pick one below.");
    } catch {
      setNote("Couldn't get your location. Pick a city below.");
    } finally {
      setLocating(false);
    }
  }

  /** Keeps this search in the account; signed-out visitors are asked to sign in first. */
  async function saveThisSearch() {
    if (!session) return signIn();
    const err = await saveSearch(session.user.id, filters).catch(() => "Couldn't save the search. Try again.");
    setNote(err ?? `Saved "${searchLabel(filters)}". Find it in Account.`);
  }

  const header = (
    <View style={{ gap: 12, paddingBottom: 4 }}>
      <View style={{ backgroundColor: colors.brand, padding: 16, paddingTop: 18, gap: 12, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ color: "#fff", fontSize: 22, fontWeight: "700" }}>Find your next home</Text>
          <NotificationBell light />
        </View>
        <View style={{ flexDirection: "row", backgroundColor: "rgba(255,255,255,0.15)", borderRadius: 12, padding: 4 }}>
          {TABS.map(([k, label]) => (
            <Pressable
              key={k}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === k }}
              onPress={() => tab !== k && setFilters((f) => searchTab(k, f))}
              style={{ flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: "center", backgroundColor: tab === k ? "#fff" : "transparent" }}
            >
              <Text style={{ fontWeight: "700", color: tab === k ? colors.brand : "#fff" }}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <SearchBox
              placeholder="Locality, project or landmark"
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
              onSubmitEditing={() => setFilters((f) => ({ ...f, q: query || null }))}
            />
          </View>
          <MicButton
            light
            onText={(t, final) => {
              const q = t.replace(/[.?!]$/, "");
              setQuery(q);
              if (final) setFilters((f) => ({ ...f, q: q || null }));
            }}
          />
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        <FilterChip icon="navigate" label={locating ? "Locating…" : "Near me"} onPress={nearMe} />
        <FilterChip label="All cities" selected={!filters.city} onPress={() => setFilters((f) => ({ ...f, city: null }))} />
        {cities.map((c) => (
          <FilterChip
            key={c.city}
            label={`${c.city} (${c.listings})`}
            selected={filters.city === c.city}
            onPress={() => setFilters((f) => ({ ...f, city: c.city }))}
          />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {tab === "pg" ? (
          <>
            <FilterChip label="For women" selected={filters.pgFor === "women"} onPress={() => flip("pgFor", "women", null)} />
            <FilterChip label="For men" selected={filters.pgFor === "men"} onPress={() => flip("pgFor", "men", null)} />
            {ROOM_SHARING.map((s) => (
              <FilterChip key={s.value} label={s.label} selected={filters.sharing === s.value} onPress={() => flip("sharing", s.value, null)} />
            ))}
            <FilterChip label="Meals included" selected={filters.meals} onPress={() => flip("meals", true, false)} />
          </>
        ) : (
          <>
            {BHK.map((b) => (
              <FilterChip key={b} label={b === 4 ? "4+ BHK" : `${b} BHK`} selected={filters.bhk === b} onPress={() => flip("bhk", b, null)} />
            ))}
            {TYPES[tab].map((t) => (
              <FilterChip key={t} label={propertyLabel("type", t)} selected={filters.type === t} onPress={() => flip("type", t, null)} />
            ))}
          </>
        )}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {MOVE_IN.map((m) => (
          <FilterChip key={m.value} label={m.label} selected={filters.moveIn === m.value} onPress={() => flip("moveIn", m.value, null)} />
        ))}
        {MAX_BUDGETS[tab].map((n) => (
          <FilterChip key={n} label={`Up to ${formatINR(n)}`} selected={filters.max === n} onPress={() => flip("max", n, null)} />
        ))}
      </ScrollView>

      <View style={{ paddingHorizontal: 16, gap: 4 }}>
        {note ? <Text style={styles.muted}>{note}</Text> : null}
        <ErrorText message={error} />
        {filters.city ? (
          <Pressable onPress={() => openArea(filters.city!, null)} hitSlop={6} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4 }}>
            <Icon name="trending-up-outline" size={15} color={colors.brand} />
            <Text style={{ color: colors.brand, fontWeight: "600", fontSize: 13 }}>Prices and localities in {filters.city}</Text>
          </Pressable>
        ) : null}
        {listings ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <Text style={[styles.muted, { flexShrink: 1 }]}>
            {tab === "pg" ? `${total} ${total === 1 ? "PG or shared room" : typePlural("shared_living")}` : `${total} ${total === 1 ? "home" : "homes"} ${tab === "rent" ? "for rent" : "for sale"}`}
            {filters.city ? ` in ${filters.city}` : ""}
          </Text>
            <Pressable onPress={saveThisSearch} hitSlop={8} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Icon name="bookmark-outline" size={15} color={colors.brand} />
              <Text style={{ color: colors.brand, fontWeight: "600", fontSize: 13 }}>Save this search</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );

  return (
    <FlatList
      style={styles.screen}
      data={listings ?? []}
      keyExtractor={(l) => l.id}
      ListHeaderComponent={header}
      contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
      renderItem={({ item, index }) => (
        <View style={{ paddingHorizontal: 16, gap: 12 }}>
          <ListingCard listing={item} onPress={() => openListing(item.id)} saved={saved.includes(item.id)} onToggleSave={() => toggleSave(item.id)} />
          {index === 0 && ad ? <AdCard ad={ad} openListing={openListing} /> : null}
        </View>
      )}
      onEndReached={more}
      onEndReachedThreshold={0.5}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
      ListEmptyComponent={
        listings ? (
          <View style={{ alignItems: "center", padding: 32, gap: 8 }}>
            <Icon name="home-outline" size={40} color={colors.muted} />
            <Text style={[styles.muted, { textAlign: "center" }]}>No homes match yet. Try another city or clear the filters.</Text>
          </View>
        ) : (
          <ActivityIndicator style={{ marginTop: 32 }} color={colors.brand} />
        )
      }
      ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.brand} /> : undefined}
    />
  );
}

function FilterChip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress: () => void; icon?: "navigate" }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, { flexDirection: "row", alignItems: "center", gap: 6 }, selected && { backgroundColor: colors.brand, borderColor: colors.brand }]}
    >
      {icon ? <Icon name={icon} size={14} color={selected ? "#fff" : colors.brand} /> : null}
      <Text style={[styles.chipText, selected && { color: "#fff" }]}>{label}</Text>
    </Pressable>
  );
}
