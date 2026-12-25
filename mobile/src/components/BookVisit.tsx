import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { bookVisit } from "../lib/buyer";
import { VISIT_HOURS, hourLabel, visitTime, visitTimeOk } from "../lib/buyer-logic";
import { formatDateTime } from "../lib/shared";
import { dayLabel } from "./ScheduleVisit";
import { Button, Card, Chip, ErrorText, Field, styles } from "./ui";

/** A buyer asks to visit: pick a day in the next two weeks and an hour. The owner or agent gets a lead and a visit. */
export function BookVisit({ propertyId, who, details, askDetails }: { propertyId: string; who: string; details: { name: string; phone: string } | null; askDetails: () => void }) {
  const [day, setDay] = useState(1);
  const [hour, setHour] = useState(11);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = new Date();
  const when = visitTime(now, day, hour);
  const ok = visitTimeOk(now, when);

  async function book() {
    if (!details?.name || !details.phone) return askDetails();
    setBusy(true);
    const err = await bookVisit(propertyId, details, when, note);
    setBusy(false);
    setError(err);
    if (!err) setBooked(when);
  }

  return (
    <Card>
      <Text style={styles.label}>Book a site visit</Text>
      {booked ? (
        <Text style={{ color: "#047857" }}>
          Visit requested for {formatDateTime(booked.toISOString())}. The {who} will call to confirm.
        </Text>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {Array.from({ length: 14 }, (_, d) => (
              <Chip key={d} label={dayLabel(d, now)} selected={d === day} onPress={() => setDay(d)} />
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {VISIT_HOURS.map((h) => (
              <Chip key={h} label={hourLabel(h)} selected={h === hour} onPress={() => setHour(h)} />
            ))}
          </ScrollView>
          <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="Anything they should know" />
          <ErrorText message={error} />
          <Button title={ok ? "Request this visit" : "Pick a later time"} icon="calendar-outline" variant="secondary" disabled={!ok} loading={busy} onPress={book} />
          <View>
            <Text style={[styles.rowSub, { fontSize: 12 }]}>The {who} gets your name and number.</Text>
          </View>
        </>
      )}
    </Card>
  );
}
