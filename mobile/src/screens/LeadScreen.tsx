import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { LogForm } from "../components/LogForm";
import { ScheduleVisit } from "../components/ScheduleVisit";
import {
  Button,
  Card,
  Centered,
  Chip,
  ChipRow,
  ErrorText,
  SectionTitle,
  StatusPill,
  colors,
  openWhatsApp,
  styles
} from "../components/ui";
import { DetailSkeleton } from "../components/Skeleton";
import { useCalls } from "../lib/calls";
import {
  changeStatus,
  getLead,
  getMatchingProperties,
  getOrgProfile,
  getProfileName,
  getTemplates,
  logInteraction,
  siteUrl
} from "../lib/data";
import { describeRequirement, formatStatusNote, primaryRequirement } from "../lib/logic";
import {
  LEAD_STATUSES,
  LOST_REASONS,
  fillTemplate,
  formatDateTime,
  formatINR,
  formatPhone,
  labelFor,
  type LeadStatus,
  type MessageTemplate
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
              onPress={() => openWhatsApp(lead.phone, `Hi ${lead.full_name.split(" ")[0]}, `)}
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

      {lead.phone && session ? <TemplateCard orgId={org.orgId} orgName={org.orgName} userId={session.user.id} lead={lead} onSent={load} /> : null}

      <StageForm orgId={org.orgId} lead={lead} onSaved={load} />

      <SectionTitle title="Matching listings" count={matches.length} />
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
          {i.note ? <Text style={{ color: colors.foreground }}>{i.kind === "status_change" ? formatStatusNote(i.note) : i.note}</Text> : null}
          {i.next_follow_up_at ? <Text style={styles.muted}>Follow up {formatDateTime(i.next_follow_up_at)}</Text> : null}
          <Text style={[styles.muted, { fontSize: 12 }]}>{formatDateTime(i.created_at)}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

/** Saved WhatsApp messages: pick, edit, send. Sending is logged on the timeline. */
function TemplateCard({
  orgId,
  orgName,
  userId,
  lead,
  onSent
}: {
  orgId: string;
  orgName: string;
  userId: string;
  lead: Lead;
  onSent: () => void;
}) {
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [ctx, setCtx] = useState<{ agent: string; site: string | null }>({ agent: "", site: null });

  useEffect(() => {
    Promise.all([getTemplates(orgId), getProfileName(userId), getOrgProfile(orgId)]).then(([t, name, profile]) => {
      setTemplates(t);
      setCtx({ agent: (name ?? orgName).split(" ")[0], site: profile?.slug ? siteUrl(profile.slug) : null });
    });
  }, [orgId, userId, orgName]);

  const pick = (t: MessageTemplate) => {
    setSelected(t.id);
    setText(
      fillTemplate(t.body, {
        name: lead.full_name.split(" ")[0],
        agent: ctx.agent,
        agency: orgName,
        property: lead.properties?.title,
        site: ctx.site
      })
    );
  };

  async function send() {
    openWhatsApp(lead.phone, text);
    const name = templates.find((t) => t.id === selected)?.name ?? "message";
    try {
      await logInteraction(orgId, lead.id, { kind: "whatsapp", outcome: null, note: `Sent “${name}”: ${text.slice(0, 300)}`, nextFollowUpAt: null });
      onSent();
    } catch {
      // Sending still worked; logging can be redone by hand.
    }
  }

  return (
    <Card>
      <Text style={styles.label}>Send a saved message</Text>
      <ChipRow>
        {templates.map((t) => (
          <Chip key={t.id} label={t.name} selected={selected === t.id} onPress={() => pick(t)} />
        ))}
      </ChipRow>
      {selected ? (
        <>
          <TextInput value={text} onChangeText={setText} multiline style={[styles.input, { minHeight: 90, textAlignVertical: "top" }]} />
          <Button title="Open in WhatsApp" icon="logo-whatsapp" variant="whatsapp" onPress={send} />
        </>
      ) : null}
    </Card>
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
