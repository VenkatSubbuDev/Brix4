// Phone notifications (Android, through Firebase). Nothing is asked or sent until the person turns them on.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { pushTarget, type PushTarget } from "./push-target";
import { supabase } from "./supabase";

/** Only in builds made with the Firebase file (see docs/phone-notifications.md); elsewhere the switch doesn't show. */
export const pushSupported = Platform.OS === "android" && process.env.EXPO_PUBLIC_PUSH === "1";

const STATE_KEY = "brix4-push"; // "on", "off" or "later"
const TOKEN_KEY = "brix4-push-token";
const CHANNEL = "updates";

export type PushState = "on" | "off" | "later" | "new";

export async function getPushState(): Promise<PushState> {
  const v = await AsyncStorage.getItem(STATE_KEY);
  if (v === "on") return (await Notifications.getPermissionsAsync()).granted ? "on" : "off";
  return v === "off" || v === "later" ? v : "new";
}

export const notNow = () => AsyncStorage.setItem(STATE_KEY, "later");

async function register() {
  const token = String((await Notifications.getDevicePushTokenAsync()).data);
  const { error } = await supabase.rpc("save_push_token", { p_token: token });
  if (error) throw error;
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

/** Asks Android for permission and registers this phone. "blocked": only the phone's settings can allow it now. */
export async function turnOnPush(): Promise<"on" | "refused" | "blocked"> {
  // Android 13 shows its question only once a channel exists.
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: "Leads, messages and new homes",
    importance: Notifications.AndroidImportance.HIGH,
    // On a locked phone, names and messages show only if the person allows it.
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE
  });
  const p = await Notifications.requestPermissionsAsync();
  if (!p.granted) return p.canAskAgain ? "refused" : "blocked";
  await register();
  await AsyncStorage.setItem(STATE_KEY, "on");
  return "on";
}

async function forgetPhone() {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) return;
  const { error } = await supabase.rpc("remove_push_token", { p_token: token });
  if (error) throw error;
  await AsyncStorage.removeItem(TOKEN_KEY);
}

export async function turnOffPush() {
  await forgetPhone();
  await AsyncStorage.setItem(STATE_KEY, "off");
}

/** Signs out, first making sure this phone gets no more of this person's notifications. Never waits more than 3 seconds. */
export async function signOut() {
  if (pushSupported) {
    await Promise.race([forgetPhone().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
    // If that didn't get through, a new address makes the old one stop working.
    if (await AsyncStorage.getItem(TOKEN_KEY)) await Notifications.unregisterForNotificationsAsync().catch(() => {});
    await AsyncStorage.multiRemove([TOKEN_KEY, STATE_KEY]);
  }
  await supabase.auth.signOut();
}

/** Firebase changes a phone's address now and then: save the current one each time the app starts signed in. */
export function usePushRegistration(userId: string | undefined) {
  useEffect(() => {
    if (!pushSupported || !userId) return;
    getPushState()
      .then((s) => (s === "on" ? register() : undefined))
      .catch(() => {});
  }, [userId]);
}

// ---------------------------------------------------------------------------
// Taps
// ---------------------------------------------------------------------------

let pending: PushTarget | null = null;
const listeners = new Set<() => void>();

function received(r: Notifications.NotificationResponse | null) {
  const target = pushTarget(r?.notification.request.content.data?.link);
  if (!target) return;
  pending = target;
  listeners.forEach((l) => l());
}

if (pushSupported) {
  // Also show it while the app is open.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false })
  });
  Notifications.addNotificationResponseReceivedListener((r) => {
    received(r);
    Notifications.clearLastNotificationResponse();
  });
  // The tap that started the app.
  received(Notifications.getLastNotificationResponse());
  Notifications.clearLastNotificationResponse();
}

/** Runs `open` for a tapped notification: once `ready`, and once per tap. Return false to leave it for another screen. */
export function usePushTarget(ready: boolean, open: (t: PushTarget) => boolean) {
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  });
  useEffect(() => {
    if (!ready) return;
    const run = () => {
      const t = pending;
      if (t && latest.current(t)) pending = null;
    };
    run();
    listeners.add(run);
    return () => {
      listeners.delete(run);
    };
  }, [ready]);
}
