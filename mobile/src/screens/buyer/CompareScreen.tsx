import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from "react-native";
import { Card, ErrorText, Icon, colors, styles } from "../../components/ui";
import { compareRows } from "../../lib/buyer-logic";
import { listingsByIds, type Listing } from "../../lib/portal";
import { TextLink, ToolHeader } from "../tools/common";

const COL = 156;

/** Up to four homes side by side. The whole table scrolls sideways together, so rows stay lined up. */
export function CompareScreen({ ids, toggle, clear, openListing }: { ids: string[]; toggle: (id: string) => void; clear: () => void; openListing: (id: string) => void }) {
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    listingsByIds(ids)
      .then(setListings)
      .catch(() => setError("Couldn't load these homes. Check your internet and try again."));
  }, [ids]);

  const shown = listings?.filter((l) => ids.includes(l.id)) ?? [];
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ToolHeader title="Compare homes" sub="Up to four homes, side by side." right={ids.length ? <TextLink title="Clear all" onPress={clear} /> : undefined} />
      <ErrorText message={error} />
      {!ids.length ? (
        <Card>
          <Text style={styles.muted}>Open a home and tap Compare to add it here.</Text>
        </Card>
      ) : !listings ? (
        error ? null : <ActivityIndicator style={{ marginTop: 24 }} color={colors.brand} />
      ) : !shown.length ? (
        <Card>
          <Text style={styles.muted}>These homes are no longer available.</Text>
        </Card>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View style={{ gap: 10, paddingBottom: 8 }}>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {shown.map((l) => (
                <View key={l.id} style={{ width: COL, gap: 6 }}>
                  <Pressable onPress={() => openListing(l.id)} accessibilityRole="link" accessibilityLabel={l.title} style={{ gap: 6 }}>
                    <View style={{ height: 108, borderRadius: 12, overflow: "hidden", backgroundColor: colors.surfaceMuted, alignItems: "center", justifyContent: "center" }}>
                      {l.hero_image_url ? (
                        <Image source={{ uri: l.hero_image_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                      ) : (
                        <Icon name="image-outline" size={28} color={colors.muted} />
                      )}
                    </View>
                    <Text style={[styles.rowTitle, { color: colors.brand, minHeight: 38 }]} numberOfLines={2}>
                      {l.title}
                    </Text>
                  </Pressable>
                  <TextLink title="Remove" danger onPress={() => toggle(l.id)} />
                </View>
              ))}
            </View>
            {compareRows(shown).map((row) => (
              <View key={row.label} style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, gap: 2 }}>
                <Text style={{ fontSize: 12, color: colors.muted }}>{row.label}</Text>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  {row.values.map((v, i) => (
                    <Text key={shown[i].id} style={{ width: COL, color: colors.foreground, fontWeight: "500" }}>
                      {v}
                    </Text>
                  ))}
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </ScrollView>
  );
}
