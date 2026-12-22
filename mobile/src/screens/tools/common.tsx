import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { colors, styles } from "../../components/ui";

/** Title and one-line explanation at the top of a tool screen. */
export function ToolHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
      <View style={{ flexShrink: 1, gap: 2 }}>
        <Text style={styles.h1}>{title}</Text>
        {sub ? <Text style={styles.muted}>{sub}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/** Two or three segment tabs (Active / Past, 7 / 30 / 90 days). */
export function Segments<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: "row", backgroundColor: colors.surfaceMuted, borderRadius: 12, padding: 4 }}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === o.value }}
          onPress={() => onChange(o.value)}
          style={{ flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: "center", backgroundColor: value === o.value ? colors.surface : "transparent" }}
        >
          <Text style={{ fontWeight: "600", fontSize: 13, color: value === o.value ? colors.brand : colors.muted }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Small number tile in a 2-column grid. */
export function Tile({ label, value, alert }: { label: string; value: string | number; alert?: boolean }) {
  return (
    <View style={[styles.card, { flexBasis: "47%", flexGrow: 1, padding: 12, gap: 2 }]}>
      <Text style={{ fontSize: 12, color: colors.muted }}>{label}</Text>
      <Text style={{ fontSize: 20, fontWeight: "700", color: alert ? colors.danger : colors.foreground }}>{value}</Text>
    </View>
  );
}

export function Tiles({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{children}</View>;
}

export function TextLink({ title, onPress, danger }: { title: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button">
      <Text style={{ color: danger ? colors.danger : colors.brand, fontWeight: "600", fontSize: 13 }}>{title}</Text>
    </Pressable>
  );
}
