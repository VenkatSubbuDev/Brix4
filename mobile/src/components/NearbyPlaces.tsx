import { useEffect, useState } from "react";
import { Linking, Text, View } from "react-native";
import { getNearby, type Nearby } from "../lib/places";
import { Card, Icon, colors, styles, type IconName } from "./ui";

const ICONS: Record<string, IconName> = {
  metro: "train-outline",
  bus: "bus-outline",
  school: "school-outline",
  hospital: "medkit-outline",
  shopping: "cart-outline",
  airport: "airplane-outline"
};

/** Metro, schools, hospitals and more near a home. Shows nothing when the map has no answer. */
export function NearbyPlaces({ listing: l }: { listing: { latitude: number | null; longitude: number | null; locality: string | null; city: string } }) {
  const [near, setNear] = useState<Nearby | null>(null);
  const { latitude, longitude, locality, city } = l;
  useEffect(() => {
    let on = true;
    getNearby({ latitude, longitude, locality, city }).then((n) => on && setNear(n));
    return () => {
      on = false;
    };
  }, [latitude, longitude, locality, city]);

  if (!near?.groups.length) return null;
  return (
    <Card>
      <Text style={styles.label}>What&apos;s nearby</Text>
      <Text style={[styles.rowSub, { fontSize: 12 }]}>
        Straight-line distance{near.centre ? ` from the middle of ${locality}. The owner hasn't pinned the exact place yet` : ""}.
      </Text>
      {near.groups.map((g) => (
        <View key={g.kind} style={{ gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name={ICONS[g.kind] ?? "location-outline"} size={16} color={colors.brand} />
            <Text style={{ color: colors.foreground, fontWeight: "600" }}>{g.label}</Text>
          </View>
          {g.places.map((p) => (
            <View key={p.name} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingLeft: 22 }}>
              <Text style={[styles.rowSub, { flex: 1 }]} numberOfLines={1}>{p.name}</Text>
              <Text style={styles.rowSub}>{p.distance}</Text>
            </View>
          ))}
        </View>
      ))}
      <Text style={[styles.rowSub, { fontSize: 11 }]} onPress={() => Linking.openURL("https://www.openstreetmap.org/copyright")}>
        Places from © OpenStreetMap contributors
      </Text>
    </Card>
  );
}
