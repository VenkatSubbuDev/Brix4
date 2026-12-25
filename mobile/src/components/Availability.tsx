import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { setAvailability } from "../lib/data";
import { CHOICE_LABELS, availabilityState, istToday, shortDate, type AvailabilityChoice, type AvailabilityFields } from "../lib/shared";
import { Button, Chip, ChipRow, ErrorText, colors, styles } from "./ui";

const AHEAD = [
  { days: 15, label: "In 15 days" },
  { days: 30, label: "In 1 month" },
  { days: 60, label: "In 2 months" },
  { days: 90, label: "In 3 months" },
  { days: 180, label: "In 6 months" }
];
const inDays = (days: number) => istToday(new Date(Date.now() + days * 86400000));

/** When a home becomes free: now, or some months ahead. */
export function FreeFromPicker({ value, onChange, nowLabel }: { value: string | null; onChange: (date: string | null) => void; nowLabel: string }) {
  return (
    <View style={{ gap: 6 }}>
      <ChipRow>
        <Chip label={nowLabel} selected={!value} onPress={() => onChange(null)} />
        {AHEAD.map((a) => (
          <Chip key={a.days} label={a.label} selected={value === inDays(a.days)} onPress={() => onChange(inDays(a.days))} />
        ))}
      </ChipRow>
      {value ? <Text style={[styles.rowSub, { fontSize: 12 }]}>Free from {shortDate(value)}. You can set an exact day on the website.</Text> : null}
    </View>
  );
}

/** One-tap answers for a listing's owner: Still available, Mark rented or sold, Show again. */
export function AvailabilityButtons({ orgId, id, listing, onChanged, limitHint }: { orgId: string; id: string; listing: AvailabilityFields; onChanged: () => void; limitHint?: string }) {
  const [busy, setBusy] = useState<AvailabilityChoice | null>(null);
  const [renting, setRenting] = useState(false);
  const [freeFrom, setFreeFrom] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const s = availabilityState(listing);

  async function save(choice: AvailabilityChoice) {
    setError(null);
    setBusy(choice);
    const err = await setAvailability(orgId, id, choice, freeFrom, limitHint).catch(() => "Couldn't save. Check your internet and try again.");
    setBusy(null);
    if (err) return setError(err);
    setRenting(false);
    onChanged();
  }

  function choose(choice: AvailabilityChoice) {
    if (choice === "rented") return setRenting(true);
    if (choice !== "sold") return save(choice);
    Alert.alert("Mark as sold?", "It comes off Brix4. You can show it again any time.", [
      { text: "Cancel", style: "cancel" },
      { text: "Mark sold", onPress: () => save("sold") }
    ]);
  }

  if (!s.choices.length) return null;
  return (
    <View style={{ gap: 8 }}>
      {s.ask ? <Text style={{ color: colors.foreground, fontWeight: "700" }}>{listing.is_public ? "Is this still available?" : "Hidden from buyers"}</Text> : null}
      {s.note ? <Text style={styles.rowSub}>{s.note}</Text> : null}
      {renting ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>When will it be free again?</Text>
          <FreeFromPicker value={freeFrom} onChange={setFreeFrom} nowLabel="Not sure" />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button title="Mark rented" loading={busy === "rented"} onPress={() => save("rented")} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Cancel" variant="secondary" onPress={() => setRenting(false)} />
            </View>
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 8 }}>
          {s.choices.map((c, i) => (
            <View key={c} style={{ flex: 1 }}>
              <Button title={CHOICE_LABELS[c]} variant={i === 0 && s.ask ? undefined : "secondary"} loading={busy === c} disabled={!!busy} onPress={() => choose(c)} />
            </View>
          ))}
        </View>
      )}
      <ErrorText message={error} />
    </View>
  );
}
