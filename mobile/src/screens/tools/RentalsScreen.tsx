import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, RefreshControl, Text, View } from "react-native";
import { FormScroll } from "../../components/FormScroll";
import { Button, Card, Chip, ChipRow, ErrorText, Field, colors, styles } from "../../components/ui";
import { formatDate, formatINR, parseIndianAmount, phoneDigits } from "../../lib/shared";
import { useSession } from "../../lib/session";
import { useBackHandler } from "../../lib/useBack";
import {
  agreementEnd,
  createRental,
  daysUntil,
  firstOfNextMonth,
  listRentals,
  markCommissionReceived,
  parseDayMonthYear,
  setRentalStatus,
  todayInIndia,
  type NewRental,
  type Rental
} from "../../lib/tools";
import { Segments, TextLink, ToolHeader } from "./common";

/** Flats you have let, with renewal dates and commission (web: /dashboard/rentals). */
export function RentalsScreen() {
  const { org } = useSession();
  const [tab, setTab] = useState<"active" | "past">("active");
  const [rentals, setRentals] = useState<Rental[] | null>(null);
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
      setRentals(await listRentals(org.orgId, tab));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [org, tab]);
  useEffect(() => {
    setRentals(null);
    load();
  }, [load]);

  const endingSoon = tab === "active" ? (rentals ?? []).filter((r) => daysUntil(r.end_date) <= 30).length : 0;

  return (
    <FormScroll
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <ToolHeader
        title="Rentals"
        sub={`Brix4 reminds you 30 and 7 days before an agreement ends.${endingSoon ? ` ${endingSoon} ending within 30 days.` : ""}`}
        right={!adding ? <TextLink title="+ Add" onPress={() => setAdding(true)} /> : null}
      />
      {adding && org ? (
        <AddRental
          orgId={org.orgId}
          onDone={(saved) => {
            setAdding(false);
            if (saved) load();
          }}
        />
      ) : null}
      <Segments value={tab} onChange={setTab} options={[{ value: "active", label: "Active" }, { value: "past", label: "Renewed and ended" }]} />
      <ErrorText message={error} />
      {rentals && rentals.length === 0 ? (
        <Text style={styles.muted}>{tab === "active" ? "No active rentals. Add one when a tenant signs, and you'll get renewal reminders." : "Nothing here yet."}</Text>
      ) : null}
      {(rentals ?? []).map((r) => (
        <RentalCard key={r.id} rental={r} active={tab === "active"} orgId={org?.orgId ?? ""} onChanged={load} />
      ))}
    </FormScroll>
  );
}

function RentalCard({ rental: r, active, orgId, onChanged }: { rental: Rental; active: boolean; orgId: string; onChanged: () => void }) {
  const days = daysUntil(r.end_date);
  const soon = active && days <= 30;
  const tenant = phoneDigits(r.tenant_phone);
  const landlord = phoneDigits(r.landlord_phone);
  const act = (title: string, run: () => Promise<void>) =>
    Alert.alert(title, undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Yes", onPress: () => run().then(onChanged).catch((e: Error) => Alert.alert("Couldn't save", e.message)) }
    ]);
  return (
    <Card style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.rowTitle}>{r.tenant_name}</Text>
          <Text style={styles.rowSub}>{r.properties?.title ?? "Property not in Brix4"}</Text>
        </View>
        <Text style={{ fontWeight: "700", color: colors.foreground }}>{formatINR(r.monthly_rent)}/mo</Text>
      </View>
      <Text style={[styles.rowSub, soon && { color: colors.accentStrong, fontWeight: "600" }]}>
        Ends {formatDate(r.end_date)}
        {soon ? ` · ${days < 0 ? "Ended" : days === 0 ? "today" : `in ${days} days`}` : ""}
      </Text>
      {r.commission_amount != null ? (
        <Text style={styles.rowSub}>
          Commission {formatINR(r.commission_amount)} · {r.commission_received ? "received" : "due"}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 4 }}>
        {tenant ? <TextLink title="Call tenant" onPress={() => Linking.openURL(`tel:+${tenant}`)} /> : null}
        {landlord ? <TextLink title="Call landlord" onPress={() => Linking.openURL(`tel:+${landlord}`)} /> : null}
        {r.commission_amount != null && !r.commission_received ? (
          <TextLink title="Commission received" onPress={() => act("Mark commission as received?", () => markCommissionReceived(orgId, r.id))} />
        ) : null}
        {active ? <TextLink title="Renewed" onPress={() => act("Mark this agreement as renewed?", () => setRentalStatus(orgId, r.id, "renewed"))} /> : null}
        {active ? <TextLink title="Ended" danger onPress={() => act("Mark this agreement as ended?", () => setRentalStatus(orgId, r.id, "ended"))} /> : null}
      </View>
    </Card>
  );
}

const LENGTHS = [11, 12, 24, 36];

function AddRental({ orgId, onDone }: { orgId: string; onDone: (saved: boolean) => void }) {
  const [r, setR] = useState<Omit<NewRental, "start_date" | "end_date">>({
    tenant_name: "",
    tenant_phone: "",
    landlord_name: "",
    landlord_phone: "",
    monthly_rent: "",
    deposit: "",
    commission: ""
  });
  const [startChoice, setStartChoice] = useState<"today" | "next" | "other">("today");
  const [otherStart, setOtherStart] = useState("");
  const [months, setMonths] = useState(11);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof r) => (v: string) => setR((x) => ({ ...x, [k]: v }));

  const start = startChoice === "today" ? todayInIndia() : startChoice === "next" ? firstOfNextMonth() : parseDayMonthYear(otherStart);
  const end = start ? agreementEnd(start, months) : null;
  const rent = parseIndianAmount(r.monthly_rent);

  async function save() {
    setError(null);
    if (!start || !end) return setError("Enter the start date like 15-01-2027.");
    setSaving(true);
    const err = await createRental(orgId, { ...r, start_date: start, end_date: end });
    setSaving(false);
    if (err) setError(err);
    else onDone(true);
  }

  return (
    <Card>
      <Text style={styles.label}>Add a rental</Text>
      <Field label="Tenant name" placeholder="Tenant's full name" value={r.tenant_name} onChangeText={set("tenant_name")} autoCapitalize="words" />
      <Field label="Tenant mobile" placeholder="10-digit mobile number" value={r.tenant_phone} onChangeText={set("tenant_phone")} keyboardType="phone-pad" />
      <Field label="Landlord name" placeholder="Owner's full name" value={r.landlord_name} onChangeText={set("landlord_name")} autoCapitalize="words" />
      <Field label="Landlord mobile" placeholder="10-digit mobile number" value={r.landlord_phone} onChangeText={set("landlord_phone")} keyboardType="phone-pad" />
      <Field label="Rent per month" placeholder="e.g. 25000" value={r.monthly_rent} onChangeText={set("monthly_rent")} keyboardType="numeric" hint={rent ? formatINR(rent) : undefined} />
      <Field label="Deposit (optional)" placeholder="e.g. 1.5 L" value={r.deposit} onChangeText={set("deposit")} />
      <Field label="Your commission (optional)" placeholder="e.g. 25000" value={r.commission} onChangeText={set("commission")} />
      <Text style={styles.label}>Agreement starts</Text>
      <ChipRow>
        <Chip label="Today" selected={startChoice === "today"} onPress={() => setStartChoice("today")} />
        <Chip label="1st of next month" selected={startChoice === "next"} onPress={() => setStartChoice("next")} />
        <Chip label="Other date" selected={startChoice === "other"} onPress={() => setStartChoice("other")} />
      </ChipRow>
      {startChoice === "other" ? <Field label="Start date" placeholder="DD-MM-YYYY" value={otherStart} onChangeText={setOtherStart} keyboardType="numbers-and-punctuation" /> : null}
      <Text style={styles.label}>Agreement length</Text>
      <ChipRow>
        {LENGTHS.map((m) => (
          <Chip key={m} label={`${m} months`} selected={months === m} onPress={() => setMonths(m)} />
        ))}
      </ChipRow>
      {start && end ? <Text style={styles.muted}>{formatDate(start)} to {formatDate(end)}</Text> : null}
      <ErrorText message={error} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button title="Cancel" variant="secondary" onPress={() => onDone(false)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="Save rental" onPress={save} loading={saving} />
        </View>
      </View>
    </Card>
  );
}
