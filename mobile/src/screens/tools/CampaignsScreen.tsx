import { useCallback, useEffect, useState } from "react";
import { Alert, RefreshControl, Text, View } from "react-native";
import { FormScroll } from "../../components/FormScroll";
import { Button, Card, Chip, ChipRow, ErrorText, Field, styles } from "../../components/ui";
import { CAMPAIGN_SOURCES, formatDate, formatINR, labelFor, parseIndianAmount } from "../../lib/shared";
import { useSession } from "../../lib/session";
import { useBackHandler } from "../../lib/useBack";
import { addCampaign, deleteCampaign, endCampaign, getCampaigns, todayInIndia, type Campaign } from "../../lib/tools";
import { TextLink, Tile, Tiles, ToolHeader } from "./common";

const perHead = (spent: number | null, n: number) => (spent && n ? formatINR(Math.round(spent / n)) : "—");

/** Ad spend per source and what it brought in (web: /dashboard/campaigns). */
export function CampaignsScreen() {
  const { org, canSeeAllLeads } = useSession();
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  useBackHandler(() => {
    setAdding(false);
    return true;
  }, adding);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!org) return;
    setError(null);
    try {
      setCampaigns(await getCampaigns(org.orgId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [org]);
  useEffect(() => {
    load();
  }, [load]);

  const list = campaigns ?? [];
  const spent = list.reduce((n, c) => n + (c.budget ?? 0), 0);
  const leads = list.reduce((n, c) => n + c.leads, 0);
  const won = list.reduce((n, c) => n + c.won, 0);
  const confirm = (title: string, run: () => Promise<void>) =>
    Alert.alert(title, undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Yes", onPress: () => run().then(load).catch((e: Error) => Alert.alert("Couldn't save", e.message)) }
    ]);

  return (
    <FormScroll
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <ToolHeader
        title="Other ad spend"
        sub="Note what you spend on 99acres, Facebook, Google and other ads. Brix4 counts the leads from that source while it ran, and how many you won."
        right={canSeeAllLeads && !adding ? <TextLink title="+ Add" onPress={() => setAdding(true)} /> : null}
      />
      {adding && org ? <AddCampaign orgId={org.orgId} onDone={(saved) => { setAdding(false); if (saved) load(); }} /> : null}
      <ErrorText message={error} />
      {list.length ? (
        <Tiles>
          <Tile label="Spent" value={formatINR(spent)} />
          <Tile label="Leads" value={leads} />
          <Tile label="Cost per lead" value={perHead(spent, leads)} />
          <Tile label="Cost per deal won" value={perHead(spent, won)} />
        </Tiles>
      ) : campaigns ? (
        <Text style={styles.muted}>No campaigns yet.{canSeeAllLeads ? " Tap + Add to note your first one." : ""}</Text>
      ) : null}
      {list.map((c) => (
        <Card key={c.id} style={{ gap: 4 }}>
          <Text style={styles.rowTitle}>{c.title}</Text>
          <Text style={styles.rowSub}>
            {labelFor("source", c.source)} · {formatDate(c.started_on)} – {c.ended_on ? formatDate(c.ended_on) : "running"}
          </Text>
          {c.notes ? <Text style={styles.rowSub}>{c.notes}</Text> : null}
          <Text style={{ fontSize: 14 }}>
            {c.budget != null ? `${formatINR(c.budget)} spent · ` : ""}
            {c.leads} leads · {c.won} won · {perHead(c.budget, c.leads)} per lead
          </Text>
          {canSeeAllLeads ? (
            <View style={{ flexDirection: "row", gap: 16, marginTop: 4 }}>
              {!c.ended_on ? <TextLink title="End today" onPress={() => confirm(`End “${c.title}” today?`, () => endCampaign(c.id))} /> : null}
              <TextLink title="Delete" danger onPress={() => confirm(`Delete “${c.title}”?`, () => deleteCampaign(c.id))} />
            </View>
          ) : null}
        </Card>
      ))}
    </FormScroll>
  );
}

function AddCampaign({ orgId, onDone }: { orgId: string; onDone: (saved: boolean) => void }) {
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [budget, setBudget] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amount = parseIndianAmount(budget);
  async function save() {
    setSaving(true);
    const err = await addCampaign(orgId, { title, source, budget, started_on: todayInIndia(), notes });
    setSaving(false);
    if (err) setError(err);
    else onDone(true);
  }
  return (
    <Card>
      <Text style={styles.label}>Add a campaign (starts today)</Text>
      <Field label="Name" placeholder="e.g. 99acres premium, December" value={title} onChangeText={setTitle} />
      <Text style={styles.label}>Where the leads come from</Text>
      <ChipRow>
        {CAMPAIGN_SOURCES.map((s) => (
          <Chip key={s} label={labelFor("source", s)} selected={source === s} onPress={() => setSource(s)} />
        ))}
      </ChipRow>
      <Field label="Amount spent (optional)" placeholder="e.g. 15000 or 1.5 L" value={budget} onChangeText={setBudget} hint={amount ? formatINR(amount) : undefined} />
      <Field label="Notes (optional)" placeholder="Package, target area…" value={notes} onChangeText={setNotes} multiline />
      <ErrorText message={error} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button title="Cancel" variant="secondary" onPress={() => onDone(false)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Save" onPress={save} loading={saving} />
        </View>
      </View>
    </Card>
  );
}
