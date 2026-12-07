"use client";

import { useActionState, useState, type ReactNode } from "react";
import { submitKeepingValues } from "@/components/leads/submit";
import type { DealState } from "@/lib/deals/actions";
import { commission, DEAL_STATUSES } from "@/lib/deals/constants";
import { formatINR, parseIndianAmount } from "@/lib/format";
import type { Deal } from "@/lib/deals/queries";

function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`block space-y-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-[color:var(--muted-foreground)]">{hint}</span> : null}
    </label>
  );
}

const amountInput = (n: number | null | undefined) => (n == null ? "" : n >= 1e5 ? formatINR(n).replace("₹", "") : String(n));

export function DealForm({
  action,
  deal: d,
  leads,
  properties,
  defaultLeadId,
  defaultPropertyId,
  submitLabel
}: {
  action: (prev: DealState, fd: FormData) => Promise<DealState>;
  deal?: Deal;
  leads: { id: string; full_name: string; phone: string | null }[];
  properties: { id: string; title: string }[];
  defaultLeadId?: string;
  defaultPropertyId?: string;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  // Live preview of the commission as the broker types.
  const [calc, setCalc] = useState({
    value: amountInput(d?.deal_value),
    pct: d?.commission_pct?.toString() ?? "",
    amount: amountInput(d?.commission_amount),
    share: d?.co_broker_share_pct?.toString() ?? ""
  });
  const preview = commission({
    deal_value: parseIndianAmount(calc.value),
    commission_pct: calc.pct ? Number(calc.pct) : null,
    commission_amount: calc.amount ? parseIndianAmount(calc.amount) : null,
    co_broker_share_pct: calc.share ? Number(calc.share) : null
  });
  const leadId = d?.lead_id ?? defaultLeadId ?? "";
  const propertyId = d?.property_id ?? defaultPropertyId ?? "";
  // Keep the current lead/property in the pickers even if they've dropped out of the lists.
  const leadList = d?.leads && !leads.some((l) => l.id === d.leads!.id) ? [d.leads, ...leads] : leads;
  const propertyList = d?.properties && !properties.some((p) => p.id === d.properties!.id) ? [d.properties, ...properties] : properties;

  return (
    <form onSubmit={submitKeepingValues(formAction)} className="space-y-6">
      <section className="surface-panel grid gap-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Deal</h2>
        <Field label="Buyer or tenant">
          <select name="lead_id" defaultValue={leadId} className="input-field">
            <option value="">Not in Brix4</option>
            {leadList.map((l) => (
              <option key={l.id} value={l.id}>
                {l.full_name}
                {l.phone ? ` · ${l.phone}` : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Property">
          <select name="property_id" defaultValue={propertyId} className="input-field">
            <option value="">Not in Brix4</option>
            {propertyList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Stage">
          <select name="status" defaultValue={d?.status ?? "token_received"} className="input-field">
            {DEAL_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Deal value" hint="Sale price, or yearly rent for rentals. 85 L, 1.2 Cr…">
          <input name="deal_value" value={calc.value} onChange={(e) => setCalc({ ...calc, value: e.target.value })} className="input-field" inputMode="decimal" />
        </Field>
        <Field label="Token amount">
          <input name="token_amount" defaultValue={amountInput(d?.token_amount)} className="input-field" inputMode="decimal" />
        </Field>
        <Field label="Token date">
          <input name="token_date" type="date" defaultValue={d?.token_date ?? ""} className="input-field" />
        </Field>
        <Field label="Agreement date">
          <input name="agreement_date" type="date" defaultValue={d?.agreement_date ?? ""} className="input-field" />
        </Field>
        <Field label="Registration date">
          <input name="registration_date" type="date" defaultValue={d?.registration_date ?? ""} className="input-field" />
        </Field>
      </section>

      <section className="surface-panel grid gap-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Commission</h2>
        <Field label="Commission %" hint="Or enter the amount below.">
          <input name="commission_pct" type="number" step="0.01" min={0} max={100} value={calc.pct} onChange={(e) => setCalc({ ...calc, pct: e.target.value })} className="input-field" />
        </Field>
        <Field label="Commission amount" hint="Leave empty to work it out from the %.">
          <input name="commission_amount" value={calc.amount} onChange={(e) => setCalc({ ...calc, amount: e.target.value })} className="input-field" inputMode="decimal" />
        </Field>
        <Field label="Co-broker">
          <input name="co_broker_name" defaultValue={d?.co_broker_name ?? ""} className="input-field" placeholder="Other agent or agency" />
        </Field>
        <Field label="Co-broker's share %">
          <input name="co_broker_share_pct" type="number" step="0.01" min={0} max={100} value={calc.share} onChange={(e) => setCalc({ ...calc, share: e.target.value })} className="input-field" />
        </Field>
        <Field label="Commission received so far">
          <input name="commission_received" defaultValue={d?.commission_received ? amountInput(d.commission_received) : ""} className="input-field" inputMode="decimal" />
        </Field>
        <div className="rounded-lg bg-[color:var(--surface-muted)] px-3 py-2 text-sm">
          <p>
            Total commission: <b>{preview.total == null ? "—" : formatINR(preview.total)}</b>
          </p>
          <p>
            Your share: <b>{preview.ours == null ? "—" : formatINR(preview.ours)}</b>
          </p>
        </div>
        <Field label="Notes" wide>
          <textarea name="notes" rows={2} defaultValue={d?.notes ?? ""} className="input-field" />
        </Field>
      </section>

      {state.error ? <p className="text-sm text-rose-600 dark:text-rose-300">{state.error}</p> : null}
      {state.message ? <p className="text-sm text-emerald-700 dark:text-emerald-300">{state.message}</p> : null}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
