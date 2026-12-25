import { Image, Pressable, Text, View } from "react-native";
import type { Listing } from "../lib/portal";
import { availableFromLabel, formatINR, priceUnit, propertyLabel, roomLine } from "../lib/shared";
import { Icon, colors, styles } from "./ui";

export function listingPrice(l: Pick<Listing, "price" | "listing_kind"> & { property_type?: string }) {
  return `${formatINR(l.price)}${priceUnit(l)}`;
}

export function listingFacts(l: Pick<Listing, "bedrooms" | "area_sqft" | "property_type" | "pg_for" | "room_sharing" | "meals_included">) {
  return [l.bedrooms ? `${l.bedrooms} BHK` : null, propertyLabel("type", l.property_type), roomLine(l) || null, l.area_sqft ? `${l.area_sqft} sq ft` : null]
    .filter(Boolean)
    .join(" · ");
}

/** One listing in the home search: photo, price, BHK, place, who posted it. */
export function ListingCard({ listing: l, onPress, saved, onToggleSave }: { listing: Listing; onPress: () => void; saved?: boolean; onToggleSave?: () => void }) {
  const from = availableFromLabel(l.available_from);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, { padding: 0, overflow: "hidden", gap: 0 }, pressed && { opacity: 0.9 }]}>
      <View style={{ height: 170, backgroundColor: colors.surfaceMuted, alignItems: "center", justifyContent: "center" }}>
        {l.hero_image_url ? (
          <Image source={{ uri: l.hero_image_url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
        ) : (
          <Icon name="image-outline" size={36} color={colors.muted} />
        )}
        <View style={{ position: "absolute", top: 10, left: 10, flexDirection: "row", gap: 6 }}>
          <Badge text={l.listing_kind === "rent" ? "For rent" : "For sale"} />
          {l.posted_by === "owner" ? <Badge text="Owner" tone={colors.whatsapp} /> : null}
          {l.verified ? <Badge text="Verified" tone="#047857" /> : null}
        </View>
        {onToggleSave ? (
          <Pressable
            accessibilityLabel={saved ? "Remove from saved" : "Save"}
            onPress={onToggleSave}
            hitSlop={8}
            style={{ position: "absolute", top: 8, right: 8, width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.92)", alignItems: "center", justifyContent: "center" }}
          >
            <Icon name={saved ? "heart" : "heart-outline"} size={20} color={saved ? colors.danger : colors.foreground} />
          </Pressable>
        ) : null}
      </View>
      <View style={{ padding: 12, gap: 3 }}>
        <Text style={{ fontSize: 18, fontWeight: "700", color: colors.foreground }}>{listingPrice(l)}</Text>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {l.title}
        </Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {listingFacts(l)}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Icon name="location-outline" size={14} color={colors.muted} />
          <Text style={styles.rowSub} numberOfLines={1}>
            {[l.locality, l.city].filter(Boolean).join(", ")}
          </Text>
        </View>
        {from ? <Text style={{ color: "#92400e", fontWeight: "600", fontSize: 13 }}>{from}</Text> : null}
      </View>
    </Pressable>
  );
}

function Badge({ text, tone = colors.brand }: { text: string; tone?: string }) {
  return (
    <View style={{ backgroundColor: "rgba(255,255,255,0.95)", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Text style={{ fontSize: 11, fontWeight: "700", color: tone }}>{text}</Text>
    </View>
  );
}
