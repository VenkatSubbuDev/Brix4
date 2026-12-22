import { useCallback, useEffect, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";
import { FormScroll } from "../components/FormScroll";
import { LogForm } from "../components/LogForm";
import { ShareSheet } from "../components/ShareSheet";
import { ScheduleVisit } from "../components/ScheduleVisit";
import {
  Button,
  Card,
  Centered,
  Chip,
  ChipRow,
  ErrorText,
  SectionTitle,
  ScorePill,
  StatusPill,
  colors,
  styles
} from "../components/ui";
import { DetailSkeleton } from "../components/Skeleton";
import { useCalls } from "../lib/calls";
import {
  changeStatus,
  getLead,
  getMatchingProperties,
  saveQualification
} from "../lib/data";
import { describeRequirement, formatStatusNote, primaryRequirement } from "../lib/logic";
import {
  INTENT_LEVELS,
  LEAD_STATUSES,
  LEAD_TIMELINES,
  LOST_REASONS,
  QUALIFICATION_CHECKS,
  formatDateTime,
  formatINR,
  formatPhone,
  isQualified,
  labelFor,
  leadScore,
  scoreBand,
  type LeadStatus,
  type Qualification
} from "../lib/shared";
import { useSession } from "../lib/session";
import type { Interaction, Lead, Property } from "../lib/types";

export function LeadScreen({
  id,
  onBack,
  openProperty,
  refreshKey
}: {
  id: string;
  onBack: () => void;
  openProperty: (id: string) => void;
  refreshKey: number;
}) {
  const { org, session } = useSession();
  const { startCall } = useCalls();
  const [lead, setLead] = useState<Lead | null>(null);
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [matches, setMatches] = useState<Property[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  const load = useCallback(async () => {
    if (!org) return;
    try {
      const res = await getLead(org.orgId, id);
      if (!res) return setNotFound(true);
      setLead(res.lead);
      setInteractions(res.interactions);
      const req = primaryRequirement(res.lead);
      setMatches(req ? (await getMatchingProperties(org.orgId, req)).slice(0, 8) : []);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [org, id]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  if (notFound) {
    return (
      <Centered>
        <Text style={styles.muted}>This lead doesn&apos;t exist or isn&apos;t assigned to you.</Text>
        <Button title="Back" variant="secondary" onPress={onBack} />
      </Centered>
    );
  }
  if (!lead || !org) {
    return error ? <Centered><ErrorText message={error} /></Centered> : <DetailSkeleton />;
  }

  const req = describeRequirement(primaryRequirement(lead));

  return (
    <FormScroll style={styles.screen} contentContainerStyle={styles.content}>
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={[styles.h1, { flexShrink: 1 }]}>{lead.full_name}</Text>
          <StatusPill status={lead.status} />
          <ScorePill score={lead.lead_score} />
        </View>
        <Text style={styles.muted}>
          {formatPhone(lead.phone)} · {labelFor("source", lead.source)}
        </Text>
        {req ? <Text style={{ color: colors.foreground }}>{req}</Text> : null}
        {lead.properties ? <Text style={styles.muted}>Interested in {lead.properties.title}</Text> : null}
        <Text style={styles.muted}>Next follow-up: {lead.next_follow_up_at ? formatDateTime(lead.next_follow_up_at) : "not set"}</Text>
        {lead.notes ? <Text style={styles.muted}>{lead.notes}</Text> : null}
      </View>

      {lead.phone ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Button title="Call" icon="call" onPress={() => startCall(lead)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              title="WhatsApp"
              icon="logo-whatsapp"
              variant="whatsapp"
              onPress={() => setSharing(true)}
            />
          </View>
        </View>
      ) : null}

      <Card>
        <Text style={styles.label}>Log what happened</Text>
        <LogForm orgId={org.orgId} leadId={lead.id} onSaved={load} />
      </Card>

      {session ? (
        <Card>
          <Text style={styles.label}>Schedule site visit</Text>
          <ScheduleVisit orgId={org.orgId} userId={session.user.id} leadId={lead.id} propertyId={lead.properties?.id ?? null} onSaved={load} />
        </Card>
      ) : null}

      {lead.phone && session ? (
        <ShareSheet
          visible={sharing}
          onClose={() => setSharing(false)}
          orgId={org.orgId}
          orgName={org.orgName}
          userId={session.user.id}
          lead={lead}
          requirement={primaryRequirement(lead)}
          listings={matches}
          onLogged={load}
        />
      ) : null}

      <QualificationCard orgId={org.orgId} lead={lead} onSaved={load} />

      <StageForm orgId={org.orgId} lead={lead} onSaved={load} />

      <SectionTitle title="Matching listings" count={matches.length} />
      {matches.length && lead.phone ? (
        <Button title="Share a listing on WhatsApp" icon="logo-whatsapp" variant="whatsapp" onPress={() => setSharing(true)} />
      ) : null}
      {matches.length === 0 ? (
        <Text style={styles.muted}>{req ? "None of your available listings fit yet." : "Add what they're looking for on the website to see matches."}</Text>
      ) : (
        <Card style={{ padding: 0, gap: 0 }}>
          {matches.map((p) => (
            <Pressable key={p.id} onPress={() => openProperty(p.id)} style={[styles.row, { borderRadius: 0 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{p.title}</Text>
                <Text style={styles.rowSub}>
                  {formatINR(p.price)}
                  {p.listing_kind === "rent" ? "/mo" : ""} · {[p.locality, p.city].filter(Boolean).join(", ")}
                </Text>
              </View>
            </Pressable>
          ))}
        </Card>
      )}

      <SectionTitle title="Timeline" count={interactions.length} />
      {interactions.length === 0 ? <Text style={styles.muted}>Nothing logged yet.</Text> : null}
      {interactions.map((i) => (
        <View key={i.id} style={{ borderLeftWidth: 2, borderLeftColor: colors.brandSoft, paddingLeft: 10, gap: 2 }}>
          <Text style={{ fontWeight: "600", color: colors.foreground }}>
            {i.kind === "status_change" ? "Stage changed" : labelFor("kind", i.kind)}
            {i.outcome ? ` · ${labelFor("outcome", i.outcome)}` : ""}
          </Text>
          {i.properties ? (
            <Text style={{ color: colors.brand, fontWeight: "600" }} onPress={() => openProperty(i.properties!.id)}>
              {i.properties.title}
            </Text>
          ) : null}
          {i.note ? <Text style={{ color: colors.foreground }}>{i.kind === "status_change" ? formatStatusNote(i.note) : i.note}</Text> : null}
          {i.next_follow_up_at ? <Text style={styles.muted}>Follow up {formatDateTime(i.next_follow_up_at)}</Text> : null}
          <Text style={[styles.muted, { fontSize: 12 }]}>{formatDateTime(i.created_at)}</Text>
        </View>
      ))}
    </FormScroll>
  );
}

function StageForm({ orgId, lead, onSaved }: { orgId: string; lead: Lead; onSaved: () => void }) {
  const [status, setStatus] = useState<LeadStatus>(lead.status);
  const [reason, setReason] = useState<string | null>(lead.lost_reason);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStatus(lead.status);
    setReason(lead.lost_reason);
  }, [lead.status, lead.lost_reason]);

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

/** Budget / locality / timeline / intent / money checklist. Score 60+ with budget and locality = qualified. */
function QualificationCard({ orgId, lead, onSaved }: { orgId: string; lead: Lead; onSaved: () => void }) {
  const initial = (): Qualification => ({
    budget_confirmed: lead.budget_confirmed ?? false,
    location_confirmed: lead.location_confirmed ?? false,
    funds_ready: lead.funds_ready ?? false,
    timeline: lead.timeline ?? null,
    intent_level: lead.intent_level ?? null
  });
  const [q, setQ] = useState<Qualification>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setQ(initial()), [lead]); // eslint-disable-line react-hooks/exhaustive-deps
  const score = leadScore(q);
  const qualified = isQualified(q);
  const changed = JSON.stringify(q) !== JSON.stringify(initial());

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await saveQualification(orgId, lead.id, q, lead.status);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
    setSaving(false);
  }

  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={styles.label}>Qualification</Text>
        <Text style={{ fontWeight: "700", color: qualified ? "#047857" : colors.muted }}>
          {score}/100 · {qualified ? "Qualified" : scoreBand(score).label}
        </Text>
      </View>
      {QUALIFICATION_CHECKS.map((c) => (
        <View key={c.key} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, color: colors.foreground }}>{c.label}</Text>
            <Text style={styles.rowSub}>{c.hint}</Text>
          </View>
          <Switch
            accessibilityLabel={c.label}
            value={q[c.key]}
            onValueChange={(v) => setQ({ ...q, [c.key]: v })}
            trackColor={{ true: colors.brand }}
          />
        </View>
      ))}
      <Text style={styles.label}>When do they want to move?</Text>
      <ChipRow>
        {LEAD_TIMELINES.map((t) => (
          <Chip key={t.value} label={t.label} selected={q.timeline === t.value} onPress={() => setQ({ ...q, timeline: q.timeline === t.value ? null : t.value })} />
        ))}
      </ChipRow>
      <Text style={styles.label}>How serious?</Text>
      <ChipRow>
        {INTENT_LEVELS.map((t) => (
          <Chip key={t.value} label={t.label} selected={q.intent_level === t.value} onPress={() => setQ({ ...q, intent_level: q.intent_level === t.value ? null : t.value })} />
        ))}
      </ChipRow>
      <Text style={[styles.rowSub, { fontSize: 12 }]}>Qualified leads (60+ with budget and locality confirmed) are the ones you can share later.</Text>
      <ErrorText message={error} />
      {changed ? <Button title="Save qualification" onPress={save} loading={saving} /> : null}
    </Card>
  );
}
