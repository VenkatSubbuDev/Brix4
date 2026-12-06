import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text } from "react-native";
import { Button, Chip, ChipRow, ErrorText, Field, styles } from "../components/ui";
import { createLead } from "../lib/data";
import { pickContact } from "../lib/device";
import { validateNewLead } from "../lib/logic";
import { LEAD_SOURCES, followUpPreset, type LeadSource } from "../lib/shared";
import { useSession } from "../lib/session";

export function AddLeadScreen({ onCreated }: { onCreated: (id: string) => void }) {
  const { org, session, canSeeAllLeads } = useSession();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState<LeadSource | null>(null);
  const [intent, setIntent] = useState<"buy" | "rent">("buy");
  const [bhk, setBhk] = useState("");
  const [budget, setBudget] = useState("");
  const [localities, setLocalities] = useState("");
  const [notes, setNotes] = useState("");
  const [callTomorrow, setCallTomorrow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existingId, setExistingId] = useState<string | null>(null);

  async function fromContacts() {
    setError(null);
    try {
      const picked = await pickContact();
      if (!picked) return;
      if (picked.name) setFullName(picked.name);
      if (picked.phone) setPhone(picked.phone);
      else setError("That contact has no phone number.");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function save() {
    if (!org) return;
    setError(null);
    setExistingId(null);
    const checked = validateNewLead({ fullName, phone, intent, bhk, budgetMaxLakh: budget, localities });
    if ("error" in checked) return setError(checked.error ?? null);
    setSaving(true);
    const res = await createLead(
      org.orgId,
      {
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        source,
        notes: notes.trim() || null,
        next_follow_up_at: callTomorrow ? followUpPreset(1).toISOString() : null,
        // Telecallers and field agents only see their own leads, so assign it to them.
        assigned_to: canSeeAllLeads ? null : (session?.user.id ?? null)
      },
      checked.requirement
    );
    setSaving(false);
    if (res.id) return onCreated(res.id);
    setError(res.error ?? "Couldn't save the lead.");
    setExistingId(res.existingLeadId ?? null);
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.h1}>Add lead</Text>
        <Button title="Pick from contacts" icon="person-add-outline" variant="secondary" onPress={fromContacts} />
        <Field label="Name" value={fullName} onChangeText={setFullName} autoCapitalize="words" />
        <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="98450 12345" />

        <Text style={styles.label}>Source</Text>
        <ChipRow>
          {LEAD_SOURCES.map((s) => (
            <Chip
              key={s.value}
              label={s.label}
              selected={source === s.value}
              onPress={() => setSource(source === s.value ? null : s.value)}
            />
          ))}
        </ChipRow>

        <Text style={styles.label}>Looking to</Text>
        <ChipRow>
          <Chip label="Buy" selected={intent === "buy"} onPress={() => setIntent("buy")} />
          <Chip label="Rent" selected={intent === "rent"} onPress={() => setIntent("rent")} />
        </ChipRow>
        <Field label="BHK" value={bhk} onChangeText={setBhk} keyboardType="number-pad" placeholder="3" />
        <Field
          label={intent === "rent" ? "Max rent (in lakh per month)" : "Max budget (in lakh)"}
          value={budget}
          onChangeText={setBudget}
          keyboardType="decimal-pad"
          placeholder={intent === "rent" ? "0.4" : "120"}
        />
        <Field label="Localities" value={localities} onChangeText={setLocalities} placeholder="Whitefield, Varthur" />
        <Field label="Notes" value={notes} onChangeText={setNotes} multiline />

        <ChipRow>
          <Chip label="Remind me to call tomorrow" selected={callTomorrow} onPress={() => setCallTomorrow(!callTomorrow)} />
        </ChipRow>

        <ErrorText message={error} />
        {existingId ? <Button title="Open the existing lead" variant="secondary" onPress={() => onCreated(existingId)} /> : null}
        <Button title="Save lead" onPress={save} loading={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
