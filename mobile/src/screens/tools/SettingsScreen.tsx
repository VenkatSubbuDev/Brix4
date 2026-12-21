import { useCallback, useEffect, useState } from "react";
import { Alert, Share, Text, View } from "react-native";
import { FormScroll } from "../../components/FormScroll";
import { Button, Card, ErrorText, Field, colors, styles } from "../../components/ui";
import { siteUrl } from "../../lib/data";
import { DEFAULT_TEMPLATES, type MessageTemplate } from "../../lib/shared";
import { useSession } from "../../lib/session";
import { openWeb } from "../../lib/web";
import {
  deleteTemplate,
  getAgencySettings,
  getInboundAddress,
  getSavedTemplates,
  saveAgencySettings,
  saveTemplate,
  type AgencySettings
} from "../../lib/tools";
import { TextLink, ToolHeader } from "./common";

/** Agency profile, WhatsApp templates and the lead import address (web: /dashboard/settings). */
export function SettingsScreen() {
  const { org, canSeeAllLeads, reload } = useSession();
  const isOwner = org?.role === "owner";
  const [agency, setAgency] = useState<AgencySettings | null>(null);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [inbound, setInbound] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    if (!org) return;
    try {
      const [a, t, i] = await Promise.all([getAgencySettings(org.orgId), getSavedTemplates(org.orgId), canSeeAllLeads ? getInboundAddress(org.orgId) : null]);
      setAgency(a);
      setTemplates(t);
      setInbound(i);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [org, canSeeAllLeads]);
  useEffect(() => {
    load();
  }, [load]);

  if (!agency || !org) return <View style={[styles.screen, styles.content]}><ToolHeader title="Settings" /><ErrorText message={error} /></View>;
  const set = (k: keyof AgencySettings) => (v: string) => {
    setSaved(false);
    setAgency({ ...agency, [k]: v });
  };

  async function saveAgency() {
    if (!org || !agency) return;
    setSaving(true);
    setError(null);
    const err = await saveAgencySettings(org.orgId, agency);
    setSaving(false);
    if (err) setError(err);
    else {
      setSaved(true);
      reload();
    }
  }

  return (
    <FormScroll style={styles.screen} contentContainerStyle={styles.content}>
      <ToolHeader title="Settings" />
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={styles.label}>Agency and public site</Text>
          {agency.slug ? <TextLink title="Open my site" onPress={() => openWeb(siteUrl(agency.slug!))} /> : null}
        </View>
        <Text style={styles.rowSub}>What buyers see on your site and in WhatsApp messages.{isOwner ? "" : " Only the owner can change these."}</Text>
        <Field label="Agency name" placeholder="Name buyers know you by" value={agency.name} onChangeText={set("name")} editable={isOwner} />
        <Field
          label="Site address"
          placeholder="your-agency"
          value={agency.slug ?? ""}
          onChangeText={set("slug")}
          autoCapitalize="none"
          editable={isOwner}
          hint={agency.slug ? siteUrl(agency.slug).replace("https://", "") : undefined}
        />
        <Field label="City" placeholder="City you work in" value={agency.city ?? ""} onChangeText={set("city")} editable={isOwner} />
        <Field label="Office phone" placeholder="10-digit mobile or landline" value={agency.phone ?? ""} onChangeText={set("phone")} keyboardType="phone-pad" editable={isOwner} />
        <Field label="WhatsApp number" placeholder="10-digit mobile number" value={agency.whatsapp_number ?? ""} onChangeText={set("whatsapp_number")} keyboardType="phone-pad" editable={isOwner} />
        <Field label="RERA agent number (optional)" placeholder="As on your RERA certificate" value={agency.rera_agent_number ?? ""} onChangeText={set("rera_agent_number")} autoCapitalize="characters" editable={isOwner} />
        <Field label="About (optional)" placeholder="Areas you cover, years in business…" value={agency.about ?? ""} onChangeText={set("about")} multiline editable={isOwner} />
        <ErrorText message={error} />
        {saved ? <Text style={{ color: "#047857" }}>Saved.</Text> : null}
        {isOwner ? <Button title="Save" onPress={saveAgency} loading={saving} /> : null}
      </Card>

      <TemplatesCard orgId={org.orgId} templates={templates} canManage={canSeeAllLeads} onChanged={load} />

      {inbound ? (
        <Card>
          <Text style={styles.label}>Get leads from 99acres, MagicBricks and ads automatically</Text>
          <Text style={styles.rowSub}>
            Leads sent to this address appear in Leads, due for a call right away. Keep it private: anyone with it can add leads. Setup steps for each portal are in Settings on the web CRM.
          </Text>
          <Text selectable style={[styles.input, { fontSize: 13 }]}>{inbound}</Text>
          <View style={{ flexDirection: "row", gap: 16 }}>
            <TextLink title="Share address" onPress={() => Share.share({ message: inbound })} />
            <TextLink
              title="Make a new address"
              danger
              onPress={() =>
                Alert.alert("Make a new address?", "The old one stops working. Update it in your portals and ad tools.", [
                  { text: "Cancel", style: "cancel" },
                  { text: "Make new", style: "destructive", onPress: () => getInboundAddress(org.orgId, true).then(setInbound) }
                ])
              }
            />
          </View>
        </Card>
      ) : null}

      <Card>
        <Text style={styles.label}>Plan</Text>
        <Text style={styles.rowSub}>
          You&apos;re on the {agency.plan === "pilot" ? "free pilot" : agency.plan} plan. Plans and billing are on the web CRM (Plan & billing).
        </Text>
      </Card>
    </FormScroll>
  );
}

function TemplatesCard({ orgId, templates, canManage, onChanged }: { orgId: string; templates: MessageTemplate[]; canManage: boolean; onChanged: () => void }) {
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = templates.length ? templates : DEFAULT_TEMPLATES;
  async function add() {
    setBusy(true);
    const err = await saveTemplate(orgId, name, body);
    setBusy(false);
    if (err) return setError(err);
    setName("");
    setBody("");
    setError(null);
    onChanged();
  }
  return (
    <Card>
      <Text style={styles.label}>WhatsApp message templates</Text>
      <Text style={styles.rowSub}>
        Pick one on a lead&apos;s page and WhatsApp opens with it filled in. {templates.length ? "" : "These are starter templates; add your own to replace them. "}
        Use {"{name}"}, {"{agent}"}, {"{agency}"}, {"{looking_for}"}, {"{listing}"} and {"{link}"}.
      </Text>
      {shown.map((t) => (
        <View key={t.id} style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, gap: 2 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ fontWeight: "600", color: colors.foreground }}>{t.name}</Text>
            {templates.length && canManage ? <TextLink title="Delete" danger onPress={() => deleteTemplate(orgId, t.id).then(onChanged)} /> : null}
          </View>
          <Text style={styles.rowSub}>{t.body}</Text>
        </View>
      ))}
      <Field label="New template name" placeholder="e.g. Weekend open house" value={name} onChangeText={setName} />
      <Field label="Message" placeholder="Hi {name}, …" value={body} onChangeText={setBody} multiline />
      <ErrorText message={error} />
      <Button title="Add template" variant="secondary" onPress={add} loading={busy} />
    </Card>
  );
}
