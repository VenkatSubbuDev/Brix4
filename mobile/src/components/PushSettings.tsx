import { useEffect, useState } from "react";
import { Linking, Switch, Text, View } from "react-native";
import { getPushState, pushSupported, turnOffPush, turnOnPush, type PushState } from "../lib/push";
import { Button, Card, ErrorText, colors, styles } from "./ui";

function usePush() {
  const [state, setState] = useState<PushState | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (pushSupported) getPushState().then(setState).catch(() => {});
  }, []);
  async function change(on: boolean) {
    setBusy(true);
    setError(null);
    try {
      if (on) {
        const r = await turnOnPush();
        setBlocked(r === "blocked");
        if (r === "on") setState("on");
      } else {
        await turnOffPush();
        setState("off");
      }
    } catch {
      setError(on ? "Couldn't turn on notifications. Check your internet and try again." : "Couldn't turn them off. Check your internet and try again.");
    }
    setBusy(false);
  }
  return { state, blocked, busy, error, change };
}

function Blocked() {
  return (
    <>
      <Text style={styles.rowSub}>Notifications are blocked for Brix4 on this phone. Allow them in the phone&apos;s settings, then turn this on.</Text>
      <Button title="Open phone settings" variant="secondary" onPress={() => Linking.openSettings()} />
    </>
  );
}

/** The on/off switch in notification settings. */
export function PushSwitch({ about }: { about: string }) {
  const { state, blocked, busy, error, change } = usePush();
  if (!pushSupported || !state) return null;
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.rowTitle}>Notifications on this phone</Text>
          <Text style={styles.rowSub}>{about}</Text>
        </View>
        <Switch value={state === "on"} disabled={busy} onValueChange={change} trackColor={{ true: colors.brand }} accessibilityLabel="Notifications on this phone" />
      </View>
      {blocked ? <Blocked /> : null}
      <ErrorText message={error} />
    </Card>
  );
}
