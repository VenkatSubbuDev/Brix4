import { useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import { startOfIstDay } from "../lib/shared";
import { scheduleVisit } from "../lib/work";
import { Button, colors, styles } from "./ui";

const IST_OFFSET_MS = 330 * 60 * 1000;
const TIMES = [
  { h: 10, label: "10 am" },
  { h: 12, label: "12 pm" },
  { h: 15, label: "3 pm" },
  { h: 17, label: "5 pm" },
  { h: 18.5, label: "6:30 pm" }
];

export function dayLabel(offset: number, now: Date) {
  if (offset === 0) return "Today";
  if (offset === 1) return "Tomorrow";
  const d = new Date(startOfIstDay(now, offset).getTime() + IST_OFFSET_MS);
  return d.toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric" });
}

/** Book a site visit with day and time chips (the app has no date picker). Same result as on the web. */
export function ScheduleVisit({
  orgId,
  userId,
  leadId,
  propertyId,
  onSaved
}: {
  orgId: string;
  userId: string;
  leadId: string;
  propertyId: string | null;
  onSaved: () => void;
}) {
  const now = new Date();
  const [day, setDay] = useState(1);
  const [hour, setHour] = useState(TIMES[0].h);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const when = new Date(startOfIstDay(now, day).getTime() + hour * 3600 * 1000);
  const past = when.getTime() < now.getTime();

  const save = async () => {
    setBusy(true);
    try {
      await scheduleVisit(orgId, userId, leadId, when, propertyId, notes);
      setNotes("");
      Alert.alert("Visit scheduled", "It shows in Site visits and as this lead's next follow-up.");
      onSaved();
    } catch (e) {
      Alert.alert("Couldn't schedule", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const chip = (key: string | number, label: string, on: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      style={[styles.chip, on && { backgroundColor: colors.brand, borderColor: colors.brand }]}
    >
      <Text style={[styles.chipText, on && { color: "#fff" }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>Day</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[0, 1, 2, 3, 4, 5, 6].map((o) => chip(o, dayLabel(o, now), o === day, () => setDay(o)))}
      </View>
      <Text style={styles.label}>Time</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{TIMES.map((t) => chip(t.label, t.label, t.h === hour, () => setHour(t.h)))}</View>
      <TextInput
        value={notes}
        onChangeText={setNotes}
        placeholder="Note (meeting point, who's coming…)"
        placeholderTextColor={colors.muted}
        style={styles.input}
      />
      <Button title={past ? "That time has passed" : busy ? "Scheduling…" : "Schedule site visit"} icon="calendar" disabled={busy || past} onPress={save} />
    </View>
  );
}
