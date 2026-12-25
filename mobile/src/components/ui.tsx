import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Image, Linking, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { useCalls } from "../lib/calls";
import { useInbox } from "../lib/inbox";
import { useRevealOnFocus } from "./FormScroll";
import { describeRequirement, primaryRequirement } from "../lib/logic";
import { formatDateTime, formatPhone, labelFor, scoreBand, whatsappUrl } from "../lib/shared";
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
  accent: "#ff9f5a",
  accentSoft: "rgba(255, 159, 90, 0.18)",
  accentStrong: "#b85f0d",
  danger: "#e11d48",
  whatsapp: "#059669"
};

export type IconName = ComponentProps<typeof Ionicons>["name"];

export function Icon({ name, size = 18, color = colors.foreground }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

export function Button({
  title,
  onPress,
  variant = "primary",
  disabled,
  loading,
  icon
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "whatsapp";
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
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
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {icon ? <Icon name={icon} color={fg} /> : null}
          <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
        </View>
      )}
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

export function Field({ label, hint, right, onFocus, style, ...props }: TextInputProps & { label: string; hint?: string; right?: ReactNode }) {
  const reveal = useRevealOnFocus();
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <TextInput
          placeholderTextColor={colors.muted}
          accessibilityLabel={label}
          style={[styles.input, { flex: 1 }, props.multiline ? { minHeight: 80, textAlignVertical: "top" } : null, style]}
          onFocus={(e) => {
            reveal?.();
            onFocus?.(e);
          }}
          {...props}
        />
        {right}
      </View>
      {hint ? <Text style={[styles.rowSub, { fontSize: 12 }]}>{hint}</Text> : null}
    </View>
  );
}

export function SearchBox(props: TextInputProps) {
  return (
    <View style={[styles.input, { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 0 }]}>
      <Icon name="search" color={colors.muted} />
      <TextInput placeholderTextColor={colors.muted} style={{ flex: 1, paddingVertical: 10, fontSize: 15, color: colors.foreground }} {...props} />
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

export function StatCard({
  label,
  value,
  hint,
  icon,
  alert,
  onPress
}: {
  label: string;
  value: number;
  hint: string;
  icon: IconName;
  alert?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.stat, pressed && { opacity: 0.85 }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ color: colors.muted, fontSize: 13, flexShrink: 1 }}>{label}</Text>
        <View style={styles.statIcon}>
          <Icon name={icon} size={16} color={colors.brand} />
        </View>
      </View>
      <Text style={{ fontSize: 28, fontWeight: "700", color: colors.foreground }}>{value}</Text>
      <Text style={{ fontSize: 12, color: alert ? colors.danger : colors.muted, fontWeight: alert ? "600" : "400" }} numberOfLines={1}>
        {hint}
      </Text>
    </Pressable>
  );
}

export function ErrorText({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return <Text style={styles.error}>{message}</Text>;
}

export function Centered({ children }: { children: ReactNode }) {
  return <View style={styles.centered}>{children}</View>;
}

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const tone =
    status === "won" || status === "available"
      ? "#047857"
      : status === "lost" || status === "withdrawn"
        ? colors.danger
        : status === "new"
          ? colors.accentStrong
          : colors.brand;
  return (
    <View style={[styles.pill, { borderColor: tone }]}>
      <Text style={[styles.pillText, { color: tone }]}>{label ?? labelFor("status", status)}</Text>
    </View>
  );
}

/** Round profile photo, or initials when there is none. */
export function Avatar({ name, url, size = 38, tone = "light" }: { name: string | null | undefined; url?: string | null; size?: number; tone?: "light" | "dark" }) {
  const initials = (name || "?")
    .split(/[\s@]/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (url) return <Image source={{ uri: url }} style={[box, { backgroundColor: colors.border }]} accessibilityLabel={name ? `${name}'s photo` : "Profile photo"} />;
  return (
    <View style={[styles.avatar, box, tone === "dark" && { backgroundColor: "rgba(255,255,255,0.2)" }]}>
      <Text style={{ color: tone === "dark" ? "#fff" : colors.brand, fontWeight: "700", fontSize: Math.round(size * 0.36) }}>{initials}</Text>
    </View>
  );
}

export function ScorePill({ score }: { score: number | null | undefined }) {
  if (score == null) return null;
  const band = scoreBand(score);
  const tone = band.tone === "hot" ? colors.danger : band.tone === "warm" ? colors.accentStrong : colors.muted;
  return (
    <View style={[styles.pill, { borderColor: tone }]} accessibilityLabel={`Lead score ${score}, ${band.label}`}>
      <Text style={[styles.pillText, { color: tone }]}>
        {band.label} {score}
      </Text>
    </View>
  );
}

export function openWhatsApp(phone: string | null, text: string) {
  const url = whatsappUrl(phone, text);
  if (url) Linking.openURL(url);
}

/** Call, WhatsApp and Chat side by side. Leave one out by not passing it. */
export function ContactBar({ onCall, onWhatsApp, onChat, unread }: { onCall?: () => void; onWhatsApp?: () => void; onChat?: () => void; unread?: boolean }) {
  const items: [string, IconName, string, (() => void) | undefined][] = [
    ["Call", "call", colors.brand, onCall],
    ["WhatsApp", "logo-whatsapp", colors.whatsapp, onWhatsApp],
    ["Chat", "chatbubble-ellipses", colors.accentStrong, onChat]
  ];
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {items.map(([label, icon, bg, onPress]) =>
        onPress ? (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={label === "Chat" && unread ? "Chat, new message" : label}
            onPress={onPress}
            style={({ pressed }) => [styles.button, { flex: 1, paddingHorizontal: 4, paddingVertical: 8, gap: 2, backgroundColor: bg, opacity: pressed ? 0.85 : 1 }]}
          >
            <Icon name={icon} color="#fff" size={20} />
            <Text style={{ color: "#fff", fontWeight: "600", fontSize: 13 }}>{label}</Text>
            {label === "Chat" && unread ? <UnreadDot /> : null}
          </Pressable>
        ) : null
      )}
    </View>
  );
}

function UnreadDot() {
  return <View style={{ position: "absolute", top: -3, right: -3, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.danger }} />;
}

/** Round call / WhatsApp buttons for a lead, and Chat once they have one. Calling arms the "how did it go?" prompt. */
export function ContactIcons({ lead }: { lead: Pick<LeadListItem, "id" | "full_name" | "phone"> }) {
  const { startCall } = useCalls();
  const { chats, openChat } = useInbox();
  const chat = chats.get(lead.id);
  if (!lead.phone) return null;
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {chat ? (
        <Pressable
          accessibilityLabel={`Chat with ${lead.full_name}${chat.unread ? ", new message" : ""}`}
          onPress={() => openChat(lead)}
          style={[styles.roundBtn, { backgroundColor: colors.accentSoft }]}
        >
          <Icon name="chatbubble-ellipses" size={18} color={colors.accentStrong} />
          {chat.unread ? <UnreadDot /> : null}
        </Pressable>
      ) : null}
      <Pressable
        accessibilityLabel={`Call ${lead.full_name}`}
        onPress={() => startCall(lead)}
        style={[styles.roundBtn, { backgroundColor: colors.surfaceMuted }]}
      >
        <Icon name="call" size={18} color={colors.brand} />
      </Pressable>
      <Pressable
        accessibilityLabel={`WhatsApp ${lead.full_name}`}
        onPress={() => openWhatsApp(lead.phone, `Hi ${lead.full_name.split(" ")[0]}, `)}
        style={[styles.roundBtn, { backgroundColor: "rgba(5,150,105,0.12)" }]}
      >
        <Icon name="logo-whatsapp" size={18} color={colors.whatsapp} />
      </Pressable>
    </View>
  );
}

/** One lead in a list: name, requirement, follow-up time, and call / WhatsApp buttons. */
export function LeadRow({ lead, onPress, overdue }: { lead: LeadListItem; onPress: () => void; overdue?: boolean }) {
  const req = describeRequirement(primaryRequirement(lead));
  const initials = lead.full_name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
      <View style={styles.avatar}>
        <Text style={{ color: colors.brand, fontWeight: "700", fontSize: 13 }}>{initials}</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {lead.full_name}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <StatusPill status={lead.status} />
          {lead.lead_score ? <ScorePill score={lead.lead_score} /> : null}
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
      <ContactIcons lead={lead} />
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  h1: { fontSize: 24, fontWeight: "700", color: colors.foreground },
  muted: { color: colors.muted, fontSize: 14 },
  button: { minHeight: 46, borderRadius: 12, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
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
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.foreground
  },
  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.foreground, marginTop: 8 },
  error: { color: colors.danger, fontSize: 14 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  pillText: { fontSize: 11, fontWeight: "600" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border
  },
  rowTitle: { fontSize: 15, fontWeight: "600", color: colors.foreground, flexShrink: 1 },
  rowSub: { fontSize: 13, color: colors.muted },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.brandSoft,
    alignItems: "center",
    justifyContent: "center"
  },
  roundBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  stat: {
    flexBasis: "47%",
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 2
  },
  statIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" }
});
