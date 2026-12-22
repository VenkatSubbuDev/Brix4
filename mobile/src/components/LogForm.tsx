import { useRef, useState } from "react";
import { MicButton, appendSpoken } from "./MicButton";
import { Text } from "react-native";
import { logInteraction } from "../lib/data";
import { CALL_OUTCOMES, followUpPreset } from "../lib/shared";
import { Button, Chip, ChipRow, ErrorText, Field, colors, styles } from "./ui";

const KINDS = [
  { value: "call", label: "Call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "visit", label: "Visit" },
  { value: "note", label: "Note" }
];

// The phone app has no date picker yet, so follow-ups use presets.
export const FOLLOW_UPS = [
  { days: 0, label: "No follow-up" },
  { days: 1, label: "Tomorrow" },
  { days: 2, label: "In 2 days" },
  { days: 3, label: "In 3 days" },
  { days: 7, label: "Next week" }
];

/** Log a call / WhatsApp / visit / note and set the next follow-up in one save. */
export function LogForm({
  orgId,
  leadId,
  onSaved,
  callOnly
}: {
  orgId: string;
  leadId: string;
  onSaved: () => void;
  callOnly?: boolean;
}) {
  const [kind, setKind] = useState("call");
  const [outcome, setOutcome] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [days, setDays] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // What the note said before the mic started, so live words replace only the spoken part.
  const voiceBase = useRef<string | null>(null);
  const onSpoken = (text: string, final: boolean) => {
    if (voiceBase.current === null) voiceBase.current = note;
    setNote(appendSpoken(voiceBase.current, text));
    if (final) voiceBase.current = null;
    if (final && kind === "call" && !outcome) setKind("note");
  };

  async function save() {
    setError(null);
    setSaved(false);
    const validOutcome = kind === "call" ? outcome : null;
    if (!note.trim() && !validOutcome) return setError(kind === "call" ? "Pick how the call went, or add a note." : "Add a note.");
    setSaving(true);
    try {
      await logInteraction(orgId, leadId, {
        kind,
        outcome: validOutcome,
        note: note.trim() || null,
        nextFollowUpAt: days ? followUpPreset(days).toISOString() : null
      });
      setNote("");
      setOutcome(null);
      setSaved(true);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {callOnly ? null : (
        <ChipRow>
          {KINDS.map((k) => (
            <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => setKind(k.value)} />
          ))}
        </ChipRow>
      )}
      {kind === "call" ? (
        <ChipRow>
          {CALL_OUTCOMES.map((o) => (
            <Chip key={o.value} label={o.label} selected={outcome === o.value} onPress={() => setOutcome(o.value)} />
          ))}
        </ChipRow>
      ) : null}
      <Field
        label="Note"
        value={note}
        onChangeText={(v) => {
          voiceBase.current = null;
          setNote(v);
        }}
        placeholder="What did they say? Tap the mic to speak it"
        multiline
        right={<MicButton onText={onSpoken} />}
      />
      <Text style={styles.label}>Next follow-up</Text>
      <ChipRow>
        {FOLLOW_UPS.map((f) => (
          <Chip key={f.days} label={f.label} selected={days === f.days} onPress={() => setDays(f.days)} />
        ))}
      </ChipRow>
      <ErrorText message={error} />
      {saved ? <Text style={{ color: colors.whatsapp }}>Logged.</Text> : null}
      <Button title="Save" onPress={save} loading={saving} />
    </>
  );
}
