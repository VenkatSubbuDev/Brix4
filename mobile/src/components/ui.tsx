import type { ReactNode } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { describeRequirement, primaryRequirement } from "../lib/logic";
import { formatDateTime, formatPhone, labelFor, whatsappUrl } from "../lib/shared";
import type { LeadListItem } from "../lib/types";

// Light theme tokens from src/app/globals.css.
export const colors = {
  background: "#f7f8fc",
  surface: "#ffffff",
  surfaceMuted: "#eef2ff",
  foreground: "#101828",
  muted: "#5f6c86",
  border: "rgba(15, 23, 42, 0.10)",
  brand: "#183475",
  brandSoft: "rgba(88, 121, 214, 0.18)",
  accentSoft: "rgba(255, 159, 90, 0.18)",
  accentStrong: "#b85f0d",
  danger: "#e11d48",
  whatsapp: "#059669"
};

export function Button({
  title,
  onPress,
  variant = "primary",
  disabled,
  loading
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "whatsapp";
  disabled?: boolean;
  loading?: boolean;
}) {
  const bg = variant === "primary" ? colors.brand : variant === "whatsapp" ? colors.whatsapp : colors.surface;
  const fg = variant === "secondary" ? colors.foreground : "#fff";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        variant === "secondary" && { borderWidth: 1, borderColor: colors.border }
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && { backgroundColor: colors.brand, borderColor: colors.brand }]}
    >
      <Text style={[styles.chipText, selected && { color: "#fff" }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={styles.chipRow}>{children}</View>;
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.muted} style={styles.input} {...props} />
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ title, count, tone }: { title: string; count?: number; tone?: "danger" }) {
  return (
    <Text style={[styles.sectionTitle, tone === "danger" && { color: colors.danger }]}>
      {title}
      {count !== undefined ? <Text style={{ color: colors.muted, fontWeight: "400" }}>  {count}</Text> : null}
    </Text>
  );
}

export function ErrorText({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return <Text style={styles.error}>{message}</Text>;
}

export function Centered({ children }: { children: ReactNode }) {
  return <View style={styles.centered}>{children}</View>;
}

export function StatusPill({ status }: { status: string }) {
  const tone =
    status === "won" ? "#047857" : status === "lost" ? colors.danger : status === "new" ? colors.accentStrong : colors.brand;
  return (
    <View style={[styles.pill, { borderColor: tone }]}>
      <Text style={[styles.pillText, { color: tone }]}>{labelFor("status", status)}</Text>
    </View>
  );
}

export function callLead(phone: string | null) {
  if (phone) Linking.openURL(`tel:${phone}`);
}

export function whatsappLead(phone: string | null, name: string) {
  const url = whatsappUrl(phone, `Hi ${name.split(" ")[0]}, `);
  if (url) Linking.openURL(url);
}

/** One lead in a list: name, requirement, follow-up time, and call / WhatsApp buttons. */
export function LeadRow({ lead, onPress, overdue }: { lead: LeadListItem; onPress: () => void; overdue?: boolean }) {
  const req = describeRequirement(primaryRequirement(lead));
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {lead.full_name}
          </Text>
          <StatusPill status={lead.status} />
        </View>
        {req ? (
          <Text style={styles.rowSub} numberOfLines={1}>
            {req}
          </Text>
        ) : null}
        <Text style={[styles.rowSub, overdue && { color: colors.danger }]} numberOfLines={1}>
          {lead.next_follow_up_at
            ? `Follow up ${formatDateTime(lead.next_follow_up_at)}`
            : `${labelFor("source", lead.source)} · ${formatPhone(lead.phone)}`}
        </Text>
      </View>
      {lead.phone ? (
        <View style={{ flexDirection: "row", gap: 6 }}>
          <Pressable accessibilityLabel={`Call ${lead.full_name}`} onPress={() => callLead(lead.phone)} style={styles.iconBtn}>
            <Text style={styles.iconText}>Call</Text>
          </Pressable>
          <Pressable
            accessibilityLabel={`WhatsApp ${lead.full_name}`}
            onPress={() => whatsappLead(lead.phone, lead.full_name)}
            style={[styles.iconBtn, { borderColor: colors.whatsapp }]}
          >
            <Text style={[styles.iconText, { color: colors.whatsapp }]}>WA</Text>
          </Pressable>
        </View>
      ) : null}
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  h1: { fontSize: 24, fontWeight: "700", color: colors.foreground },
  muted: { color: colors.muted, fontSize: 14 },
  button: { minHeight: 46, borderRadius: 10, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
  buttonText: { fontSize: 15, fontWeight: "600" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7
  },
  chipText: { fontSize: 13, color: colors.foreground, fontWeight: "500" },
  label: { fontSize: 13, fontWeight: "600", color: colors.foreground },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.foreground
  },
  card: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.foreground, marginTop: 8 },
  error: { color: colors.danger, fontSize: 14 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  pillText: { fontSize: 11, fontWeight: "600" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  rowTitle: { fontSize: 15, fontWeight: "600", color: colors.foreground, flexShrink: 1 },
  rowSub: { fontSize: 13, color: colors.muted },
  iconBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    minWidth: 44,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8
  },
  iconText: { fontSize: 13, fontWeight: "600", color: colors.brand }
});
