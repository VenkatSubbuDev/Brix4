import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { Chip, ErrorText, Icon, SearchBox, StatusPill, colors, styles } from "../components/ui";
import { listProperties } from "../lib/data";
import { formatINR, propertyLabel } from "../lib/shared";
import { useSession } from "../lib/session";
import type { Property } from "../lib/types";

const TABS = [
  { value: "active", label: "Active" },
  { value: "draft", label: "Draft" },
  { value: "sold", label: "Sold" },
  { value: "rented", label: "Rented" },
  { value: "all", label: "All" }
];

export function PropertiesScreen({ openProperty }: { openProperty: (id: string) => void }) {
  const { org } = useSession();
  const [status, setStatus] = useState("active");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Property[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQ(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    if (!org) return;
    setLoading(true);
    setError(null);
    try {
      setItems(await listProperties(org.orgId, { status, q }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [org, status, q]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <View style={styles.screen}>
      <View style={{ padding: 16, paddingBottom: 8, gap: 10 }}>
        <Text style={styles.h1}>Listings</Text>
        <SearchBox placeholder="Title, locality or project" value={search} onChangeText={setSearch} autoCapitalize="none" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {TABS.map((t) => (
            <Chip key={t.value} label={t.label} selected={status === t.value} onPress={() => setStatus(t.value)} />
          ))}
        </ScrollView>
        <ErrorText message={error} />
      </View>
      <FlatList
        data={items}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 10 }}
        refreshing={loading}
        onRefresh={load}
        renderItem={({ item: p }) => (
          <Pressable onPress={() => openProperty(p.id)} style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ fontWeight: "700", fontSize: 15, color: colors.foreground, flex: 1 }}>{p.title}</Text>
              <Text style={{ fontWeight: "700", fontSize: 15, color: colors.brand }}>
                {formatINR(p.price)}
                {p.listing_kind === "rent" ? "/mo" : ""}
              </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Icon name="location-outline" size={14} color={colors.muted} />
              <Text style={styles.rowSub} numberOfLines={1}>
                {[p.locality, p.city].filter(Boolean).join(", ")} · {propertyLabel("type", p.property_type)}
                {p.bedrooms ? ` · ${p.bedrooms} BHK` : ""}
              </Text>
            </View>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <StatusPill status={p.status} label={propertyLabel("status", p.status)} />
              <Text style={[styles.rowSub, { fontSize: 12 }]}>{p.listing_kind === "rent" ? "For rent" : "For sale"}</Text>
              {p.is_public ? <Text style={[styles.rowSub, { fontSize: 12 }]}>· On your site</Text> : null}
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          !loading ? (
            <Text style={[styles.muted, { paddingVertical: 16 }]}>
              No listings here. Add properties on the Brix4 website; they show up here and on your public site.
            </Text>
          ) : undefined
        }
      />
    </View>
  );
}
