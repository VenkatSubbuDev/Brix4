import { useEffect, useRef, type ComponentRef } from "react";
import { Dimensions, Image, Pressable, Text, View } from "react-native";
import { adSeen, adTapped, type SponsoredAd } from "../lib/ads";
import { formatINR, priceUnit, propertyLabel } from "../lib/shared";
import { openWeb } from "../lib/web";
import { Icon, colors, styles } from "./ui";

// Ads already counted as seen. Each search brings a new object, so scrolling back to a card doesn't count twice.
const seen = new WeakSet<SponsoredAd>();

/** A paid ad among the homes, always labelled Sponsored. Projects and agencies open on brix4.com inside the app. */
export function AdCard({ ad, openListing }: { ad: SponsoredAd; openListing: (id: string) => void }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  // Counted once the middle of the card is really on the screen, not when it is only loaded further down.
  useEffect(() => {
    if (seen.has(ad)) return;
    const timer = setInterval(() => {
      ref.current?.measureInWindow((_x, y, _w, h) => {
        const middle = y + h / 2;
        if (!h || middle < 0 || middle > Dimensions.get("window").height || seen.has(ad)) return;
        seen.add(ad);
        clearInterval(timer);
        adSeen(ad.ad_id);
      });
    }, 700);
    return () => clearInterval(timer);
  }, [ad]);
  const price = ad.price
    ? ad.target_kind === "project"
      ? `From ${formatINR(ad.price)}`
      : `${formatINR(ad.price)}${priceUnit({ listing_kind: ad.listing_kind ?? "sale", property_type: ad.property_type ?? undefined })}`
    : null;
  const what =
    ad.target_kind === "agency"
      ? "Property agent"
      : `${ad.target_kind === "project" ? "New project" : [ad.bedrooms ? `${ad.bedrooms} BHK` : null, propertyLabel("type", ad.property_type)].filter(Boolean).join(" · ")} · ${ad.agency_name}`;

  function open() {
    adTapped(ad);
    if (ad.target_kind === "property") openListing(ad.target_id);
    else openWeb(`https://brix4.com/${ad.target_kind === "agency" ? `agency/${ad.slug}` : `project/${ad.target_id}`}`);
  }

  return (
    <Pressable
      ref={ref}
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`Sponsored. ${ad.title}`}
      style={({ pressed }) => [styles.card, { padding: 0, overflow: "hidden", gap: 0, borderColor: "#fcd34d" }, pressed && { opacity: 0.9 }]}
    >
      <View style={{ height: 150, backgroundColor: colors.surfaceMuted, alignItems: "center", justifyContent: "center" }}>
        {ad.image_url ? (
          <Image source={{ uri: ad.image_url }} style={{ width: "100%", height: "100%" }} resizeMode={ad.target_kind === "agency" ? "contain" : "cover"} />
        ) : (
          <Icon name="image-outline" size={36} color={colors.muted} />
        )}
        <View style={{ position: "absolute", top: 10, left: 10, backgroundColor: "#fef3c7", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
          <Text style={{ fontSize: 11, fontWeight: "700", color: "#78350f" }}>Sponsored</Text>
        </View>
      </View>
      <View style={{ padding: 12, gap: 3 }}>
        {price ? <Text style={{ fontSize: 18, fontWeight: "700", color: colors.foreground }}>{price}</Text> : null}
        <Text style={styles.rowTitle} numberOfLines={1}>
          {ad.title}
        </Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {what}
        </Text>
        {ad.place ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Icon name="location-outline" size={14} color={colors.muted} />
            <Text style={styles.rowSub} numberOfLines={1}>
              {ad.place}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
