// Grey placeholders in the shape of the content, with a light band sweeping across, shown while data loads.
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { Animated, Easing, View, type DimensionValue, type ViewStyle } from "react-native";
import { colors, styles } from "./ui";

const Shine = createContext<Animated.Value | null>(null);

/** One shared animation for every bone on screen, so they sweep together. */
export function SkeletonGroup({ children }: { children: ReactNode }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(t, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.ease), useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [t]);
  return (
    <Shine.Provider value={t}>
      <View accessibilityLabel="Loading" accessibilityRole="progressbar">
        {children}
      </View>
    </Shine.Provider>
  );
}

export function Bone({ width = "100%", height = 14, radius = 8, style }: { width?: DimensionValue; height?: number; radius?: number; style?: ViewStyle }) {
  const t = useContext(Shine);
  const translateX = t ? t.interpolate({ inputRange: [0, 1], outputRange: [-300, 300] }) : 0;
  return (
    <View style={[{ width, height, borderRadius: radius, backgroundColor: colors.border, overflow: "hidden" }, style]}>
      <Animated.View
        style={{ position: "absolute", top: 0, bottom: 0, width: 120, backgroundColor: "rgba(255,255,255,0.45)", transform: [{ translateX }] }}
      />
    </View>
  );
}

/** A lead row: avatar, two lines, call buttons. */
export function RowSkeleton({ count = 6 }: { count?: number }) {
  return (
    <SkeletonGroup>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Bone width={38} height={38} radius={19} />
          <View style={{ flex: 1, gap: 8 }}>
            <Bone width={["55%", "45%", "65%"][i % 3] as DimensionValue} />
            <Bone width="80%" height={11} />
          </View>
          <Bone width={34} height={34} radius={17} />
        </View>
      ))}
    </SkeletonGroup>
  );
}

/** A listing card. */
export function CardSkeleton({ count = 4 }: { count?: number }) {
  return (
    <SkeletonGroup>
      <View style={{ gap: 10 }}>
        {Array.from({ length: count }, (_, i) => (
          <View key={i} style={[styles.card, { gap: 10 }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Bone width="55%" height={16} />
              <Bone width="22%" height={16} />
            </View>
            <Bone width="75%" height={12} />
            <Bone width={90} height={22} radius={11} />
          </View>
        ))}
      </View>
    </SkeletonGroup>
  );
}

/** A lead or listing page. */
export function DetailSkeleton() {
  return (
    <SkeletonGroup>
      <View style={{ padding: 16, gap: 14 }}>
        <Bone width="60%" height={24} />
        <Bone width="40%" />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Bone width="48%" height={44} radius={10} />
          <Bone width="48%" height={44} radius={10} />
        </View>
        <View style={[styles.card, { gap: 10 }]}>
          <Bone width="35%" height={16} />
          <Bone height={90} radius={10} />
          <Bone width="45%" height={40} radius={10} />
        </View>
        <View style={[styles.card, { gap: 10 }]}>
          <Bone width="30%" height={16} />
          <Bone width="90%" />
          <Bone width="70%" />
          <Bone width="80%" />
        </View>
      </View>
    </SkeletonGroup>
  );
}

/** Home counts: two rows of stat cards. */
export function StatsSkeleton() {
  return (
    <SkeletonGroup>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {Array.from({ length: 4 }, (_, i) => (
          <View key={i} style={[styles.card, { width: "48%", gap: 8 }]}>
            <Bone width="60%" height={11} />
            <Bone width="35%" height={24} />
            <Bone width="70%" height={10} />
          </View>
        ))}
      </View>
    </SkeletonGroup>
  );
}
