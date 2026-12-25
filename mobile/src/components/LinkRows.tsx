import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { Icon, colors, styles, type IconName } from "./ui";

/** A titled group of rows on an Account page. */
export function LinkGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      {title ? <Text style={styles.sectionTitle}>{title}</Text> : null}
      <View style={[styles.card, { padding: 0, gap: 0, overflow: "hidden" }]}>{children}</View>
    </View>
  );
}

export function LinkRow({ icon, label, sub, onPress, last, danger }: { icon: IconName; label: string; sub?: string; onPress: () => void; last?: boolean; danger?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
        !last && { borderBottomWidth: 1, borderBottomColor: colors.border },
        pressed && { backgroundColor: colors.surfaceMuted }
      ]}
    >
      <Icon name={icon} size={20} color={danger ? colors.danger : colors.brand} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontSize: 15, color: danger ? colors.danger : colors.foreground }}>{label}</Text>
        {sub ? <Text style={styles.rowSub}>{sub}</Text> : null}
      </View>
      <Icon name="chevron-forward" color={colors.muted} />
    </Pressable>
  );
}
