import { useCallback, useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import {
  Button,
  Card,
  Centered,
  Chip,
  ChipRow,
  ErrorText,
  Field,
  SectionTitle,
  StatusPill,
  callLead,
  colors,
  styles,
  whatsappLead
} from "../components/ui";
import { changeStatus, getLead, logInteraction } from "../lib/data";
import { describeRequirement, formatStatusNote, primaryRequirement } from "../lib/logic";
import {
  CALL_OUTCOMES,
  LEAD_STATUSES,
  LOST_REASONS,
  followUpPreset,
  formatDateTime,
  formatPhone,
  labelFor,
  type LeadStatus
} from "../lib/shared";
import { useSession } from "../lib/session";
import type { Interaction, Lead } from "../lib/types";

const KINDS = [
  { value: "call", label: "Call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "visit", label: "Visit" },
  { value: "note", label: "Note" }
];

// The phone app has no date picker yet, so follow-ups use the same presets as the web form.
const FOLLOW_UPS = [
  { days: 0, label: "No follow-up" },
  { days: 1, label: "Tomorrow" },
  { days: 2, label: "In 2 days" },
  { days: 3, label: "In 3 days" },
  { days: 7, label: "Next week" }
];

export function LeadScreen({ id, onBack }: { id: string; onBack: () => void }) {
  const { org } = useSession();
  const [lead, setLead] = useState<Lead | null>(null);
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!org) return;
    try {
      const res = await getLead(org.orgId, id);
      if (!res) return setNotFound(true);
      setLead(res.lead);
      setInteractions(res.interactions);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [org, id]);

  useEffect(() => {
    load();
  }, [load]);

  if (notFound) {
    return (
      <Centered>
        <Text style={styles.muted}>This lead doesn&apos;t exist or isn&apos;t assigned to you.</Text>
        <Button title="Back" variant="secondary" onPress={onBack} />
      </Centered>
    );
  }
  if (!lead) {
    return (
      <Centered>
        {error ? <ErrorText message={error} /> : <Text style={styles.muted}>Loading…</Text>}
      </Centered>
    );
  }

  const req = describeRequirement(primaryRequirement(lead));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={[styles.h1, { flexShrink: 1 }]}>{lead.full_name}</Text>
          <StatusPill status={lead.status} />
        </View>
        <Text style={styles.muted}>
          {formatPhone(lead.phone)} · {labelFor("source", lead.source)}
        </Text>
        {req ? <Text style={{ color: colors.foreground }}>{req}</Text> : null}
        {lead.properties ? <Text style={styles.muted}>Interested in {lead.properties.title}</Text> : null}
        <Text style={styles.muted}>
          Next follow-up: {lead.next_follow_up_at ? formatDateTime(lead.next_follow_up_at) : "not set"}
        </Text>
        {lead.notes ? <Text style={styles.muted}>{lead.notes}</Text> : null}
      </View>

      {lead.phone ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Button title="Call" onPress={() => callLead(lead.phone)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="WhatsApp" variant="whatsapp" onPress={() => whatsappLead(lead.phone, lead.full_name)} />
          </View>
        </View>
      ) : null}

      <LogForm orgId={org!.orgId} leadId={lead.id} onSaved={load} />
      <StageForm orgId={org!.orgId} lead={lead} onSaved={load} />

      <SectionTitle title="Timeline" count={interactions.length} />
      {interactions.length === 0 ? <Text style={styles.muted}>Nothing logged yet.</Text> : null}
      {interactions.map((i) => (
        <View key={i.id} style={{ borderLeftWidth: 2, borderLeftColor: colors.brandSoft, paddingLeft: 10, gap: 2 }}>
          <Text style={{ fontWeight: "600", color: colors.foreground }}>
            {i.kind === "status_change" ? "Stage changed" : labelFor("kind", i.kind)}
            {i.outcome ? ` · ${labelFor("outcome", i.outcome)}` : ""}
          </Text>
          {i.note ? (
            <Text style={{ color: colors.foreground }}>{i.kind === "status_change" ? formatStatusNote(i.note) : i.note}</Text>
          ) : null}
          {i.next_follow_up_at ? <Text style={styles.muted}>Follow up {formatDateTime(i.next_follow_up_at)}</Text> : null}
          <Text style={[styles.muted, { fontSize: 12 }]}>{formatDateTime(i.created_at)}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

function LogForm({ orgId, leadId, onSaved }: { orgId: string; leadId: string; onSaved: () => void }) {
  const [kind, setKind] = useState("call");
  const [outcome, setOutcome] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [days, setDays] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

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
    <Card>
      <Text style={styles.label}>Log what happened</Text>
      <ChipRow>
        {KINDS.map((k) => (
          <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => setKind(k.value)} />
        ))}
      </ChipRow>
      {kind === "call" ? (
        <ChipRow>
          {CALL_OUTCOMES.map((o) => (
            <Chip key={o.value} label={o.label} selected={outcome === o.value} onPress={() => setOutcome(o.value)} />
          ))}
        </ChipRow>
      ) : null}
      <Field label="Note" value={note} onChangeText={setNote} placeholder="What did they say?" multiline />
      <Text style={styles.label}>Next follow-up</Text>
      <ChipRow>
        {FOLLOW_UPS.map((f) => (
          <Chip key={f.days} label={f.label} selected={days === f.days} onPress={() => setDays(f.days)} />
        ))}
      </ChipRow>
      <ErrorText message={error} />
      {saved ? <Text style={{ color: colors.whatsapp }}>Logged.</Text> : null}
      <Button title="Save" onPress={save} loading={saving} />
    </Card>
  );
}

function StageForm({ orgId, lead, onSaved }: { orgId: string; lead: Lead; onSaved: () => void }) {
  const [status, setStatus] = useState<LeadStatus>(lead.status);
  const [reason, setReason] = useState<string | null>(lead.lost_reason);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changed = status !== lead.status || (status === "lost" && reason !== lead.lost_reason);

  async function save() {
    setError(null);
    if (status === "lost" && !reason) return setError("Say why the lead was lost.");
    setSaving(true);
    try {
      await changeStatus(orgId, lead.id, status, reason);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <Text style={styles.label}>Stage</Text>
      <ChipRow>
        {LEAD_STATUSES.map((s) => (
          <Chip key={s.value} label={s.label} selected={status === s.value} onPress={() => setStatus(s.value)} />
        ))}
      </ChipRow>
      {status === "lost" ? (
        <>
          <Text style={styles.label}>Why was it lost?</Text>
          <ChipRow>
            {LOST_REASONS.map((r) => (
              <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
            ))}
          </ChipRow>
        </>
      ) : null}
      <ErrorText message={error} />
      {changed ? <Button title="Update stage" onPress={save} loading={saving} /> : null}
    </Card>
  );
}
