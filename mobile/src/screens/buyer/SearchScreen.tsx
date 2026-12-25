import * as Location from "expo-location";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { ListingCard } from "../../components/ListingCard";
import { MicButton } from "../../components/MicButton";
import { ErrorText, Icon, SearchBox, colors, styles } from "../../components/ui";
import { saveSearch } from "../../lib/buyer";
import { searchLabel } from "../../lib/buyer-logic";
import { getCities, searchListings, type Listing, type Search } from "../../lib/portal";
import { useSession } from "../../lib/session";
import { canonicalCity } from "../../lib/shared";

const BHK = [1, 2, 3, 4];

/** Home seekers' main screen: Rent / Buy, city, "Near me", BHK, and the results. */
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
  const [filters, setFilters] = useState<Search>({ kind: "rent", city: null, q: null, bhk: null });
  const [query, setQuery] = useState("");
  const [cities, setCities] = useState<{ city: string; listings: number }[]>([]);
  const [listings, setListings] = useState<Listing[] | null>(null);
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
        <Text style={{ color: "#fff", fontSize: 22, fontWeight: "700" }}>Find your next home</Text>
        <View style={{ flexDirection: "row", backgroundColor: "rgba(255,255,255,0.15)", borderRadius: 12, padding: 4 }}>
          {(["rent", "sale"] as const).map((k) => (
            <Pressable
              key={k}
              accessibilityRole="tab"
              accessibilityState={{ selected: filters.kind === k }}
              onPress={() => setFilters((f) => ({ ...f, kind: k }))}
              style={{ flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: "center", backgroundColor: filters.kind === k ? "#fff" : "transparent" }}
            >
              <Text style={{ fontWeight: "700", color: filters.kind === k ? colors.brand : "#fff" }}>{k === "sale" ? "Buy" : "Rent"}</Text>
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
        {BHK.map((b) => (
          <FilterChip
            key={b}
            label={b === 4 ? "4+ BHK" : `${b} BHK`}
            selected={filters.bhk === b}
            onPress={() => setFilters((f) => ({ ...f, bhk: f.bhk === b ? null : b }))}
          />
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
            {total} {total === 1 ? "home" : "homes"} {filters.kind === "rent" ? "for rent" : "for sale"}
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
      renderItem={({ item }) => (
        <View style={{ paddingHorizontal: 16 }}>
          <ListingCard listing={item} onPress={() => openListing(item.id)} saved={saved.includes(item.id)} onToggleSave={() => toggleSave(item.id)} />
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
