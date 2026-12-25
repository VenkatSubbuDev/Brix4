import { Pressable, Text, View } from "react-native";
import { useInbox } from "../lib/inbox";
import { useSession } from "../lib/session";
import { Icon, colors } from "./ui";

/** The bell at the top of each tab, with the number of unread notifications. */
export function NotificationBell({ light }: { light?: boolean }) {
  const { session } = useSession();
  const { unread, openInbox } = useInbox();
  if (!session) return null;
  return (
    <Pressable
      onPress={openInbox}
      accessibilityRole="button"
      accessibilityLabel={unread ? `Notifications, ${unread} unread` : "Notifications"}
      hitSlop={6}
      style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: light ? "rgba(255,255,255,0.2)" : colors.surfaceMuted }}
    >
      <Icon name={unread ? "notifications" : "notifications-outline"} size={20} color={light ? "#fff" : colors.brand} />
      {unread ? (
        <View style={{ position: "absolute", top: -2, right: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: "#fff", fontSize: 11, fontWeight: "700" }}>{unread > 99 ? "99+" : unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
