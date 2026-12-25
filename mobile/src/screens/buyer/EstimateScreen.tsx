import { useState } from "react";
import { Text } from "react-native";
import { FormScroll } from "../../components/FormScroll";
import { Button, Card, Chip, ChipRow, ErrorText, Field, colors, styles } from "../../components/ui";
import { getEstimate } from "../../lib/places";
import { ESTIMATE_NONE, ESTIMATE_NOTE, ESTIMATE_TYPES, canonicalCity, estimateBasis, estimateProblem, formatINR, type Estimate, type EstimateInput } from "../../lib/shared";
import { ToolHeader } from "../tools/common";

/** What a home could sell or rent for, from similar homes on Brix4. Same as brix4.com/estimate. */
export function EstimateScreen({ post }: { post: () => void }) {
  const [form, setForm] = useState({ kind: "sale" as "sale" | "rent", type: "apartment", city: "", locality: "", area: "", bhk: null as number | null });
  const [result, setResult] = useState<{ input: EstimateInput; estimate: Estimate | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Any change hides the old figure, so it never sits under different details. */
  const set = (change: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...change }));
    setResult(null);
    setError(null);
  };

  async function run() {
    const input: EstimateInput = { ...form, city: form.city.trim() ? canonicalCity(form.city) : "", area: Number(form.area.replace(/,/g, "")) || null };
    const problem = estimateProblem(input);
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      setResult({ input, estimate: await getEstimate(input) });
    } catch {
      setError("Couldn't work it out just now. Check your internet and try again.");
    }
    setBusy(false);
  }

  const unit = result?.input.kind === "rent" ? "/month" : "";
  const e = result?.estimate;
  return (
    <FormScroll style={styles.screen} contentContainerStyle={styles.content}>
      <ToolHeader title="What is my home worth?" sub="From similar homes listed on Brix4" />
      <ChipRow>
        <Chip label="Sell" selected={form.kind === "sale"} onPress={() => set({ kind: "sale" })} />
        <Chip label="Rent it out" selected={form.kind === "rent"} onPress={() => set({ kind: "rent", type: form.type === "plot" ? "apartment" : form.type })} />
      </ChipRow>
      <ChipRow>
        {ESTIMATE_TYPES.filter((t) => form.kind === "sale" || t.value !== "plot").map((t) => (
          <Chip key={t.value} label={t.label} selected={form.type === t.value} onPress={() => set({ type: t.value })} />
        ))}
      </ChipRow>
      {form.kind === "rent" ? (
        <ChipRow>
          {[1, 2, 3, 4].map((n) => (
            <Chip key={n} label={n === 4 ? "4+ BHK" : `${n} BHK`} selected={form.bhk === n} onPress={() => set({ bhk: n })} />
          ))}
        </ChipRow>
      ) : (
        <Field label="Area (sq ft)" placeholder="1250" value={form.area} onChangeText={(area) => set({ area })} keyboardType="number-pad" />
      )}
      <Field label="City" placeholder="Bengaluru" value={form.city} onChangeText={(city) => set({ city })} />
      <Field label="Locality (optional)" placeholder="Whitefield" value={form.locality} onChangeText={(locality) => set({ locality })} />
      <ErrorText message={error} />
      <Button title="See the range" onPress={run} loading={busy} />

      {result && e ? (
        <Card>
          <Text style={styles.muted}>{result.input.kind === "rent" ? "Likely rent" : "Likely asking price"}</Text>
          <Text style={{ fontSize: 24, fontWeight: "700", color: colors.foreground }}>
            {e.low === e.high ? formatINR(e.middle) : `${formatINR(e.low)} to ${formatINR(e.high)}`}
            {unit}
          </Text>
          <Text style={{ color: colors.foreground }}>
            Middle: {formatINR(e.middle)}
            {unit}
          </Text>
          <Text style={{ color: colors.foreground, lineHeight: 20 }}>{estimateBasis(e, result.input)}</Text>
          <Text style={[styles.muted, { fontSize: 12 }]}>{ESTIMATE_NOTE}</Text>
          <Button title="Post property free" variant="secondary" onPress={post} />
        </Card>
      ) : result ? (
        <Card>
          <Text style={{ color: colors.foreground, lineHeight: 20 }}>{ESTIMATE_NONE}</Text>
        </Card>
      ) : null}
    </FormScroll>
  );
}
