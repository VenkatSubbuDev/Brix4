"use client";

import { useActionState, type ReactNode } from "react";
import { submitKeepingValues } from "@/components/leads/submit";
import type { RentalState } from "@/lib/rentals/actions";
import type { Rental } from "@/lib/rentals/queries";

function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`block space-y-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-[color:var(--muted-foreground)]">{hint}</span> : null}
    </label>
  );
}

/** 11 months from the start date, the usual Indian leave-and-licence term. */
function elevenMonths(start: string) {
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 11);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function RentalForm({
  action,
  rental: r,
  properties,
  leads,
  defaultPropertyId,
  submitLabel
}: {
  action: (prev: RentalState, fd: FormData) => Promise<RentalState>;
  rental?: Rental;
  properties: { id: string; title: string }[];
  leads: { id: string; full_name: string; phone: string | null }[];
  defaultPropertyId?: string;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const propertyList = r?.properties && !properties.some((p) => p.id === r.properties!.id) ? [r.properties, ...properties] : properties;

  return (
    <form onSubmit={submitKeepingValues(formAction)} className="space-y-6">
      <section className="surface-panel grid gap-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Property and people</h2>
        <Field label="Property" wide>
          <select name="property_id" defaultValue={r?.property_id ?? defaultPropertyId ?? ""} className="input-field">
            <option value="">Not in Brix4</option>
            {propertyList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tenant's name">
          <input name="tenant_name" required defaultValue={r?.tenant_name} className="input-field" />
        </Field>
        <Field label="Tenant's phone">
          <input name="tenant_phone" type="tel" defaultValue={r?.tenant_phone ?? ""} className="input-field" />
        </Field>
        <Field label="Tenant's lead in Brix4" hint="Optional: links the rental to their lead.">
          <select name="lead_id" defaultValue={r?.lead_id ?? ""} className="input-field">
            <option value="">None</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.full_name}
                {l.phone ? ` · ${l.phone}` : ""}
              </option>
            ))}
          </select>
        </Field>
        <div className="hidden sm:block" />
        <Field label="Landlord's name">
          <input name="landlord_name" defaultValue={r?.landlord_name ?? ""} className="input-field" />
        </Field>
        <Field label="Landlord's phone">
          <input name="landlord_phone" type="tel" defaultValue={r?.landlord_phone ?? ""} className="input-field" />
        </Field>
      </section>

      <section className="surface-panel grid gap-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Agreement</h2>
        <Field label="Monthly rent">
          <input name="monthly_rent" required defaultValue={r?.monthly_rent ?? ""} className="input-field" inputMode="decimal" placeholder="45000" />
        </Field>
        <Field label="Deposit">
          <input name="deposit" defaultValue={r?.deposit ?? ""} className="input-field" inputMode="decimal" placeholder="2 L" />
        </Field>
        <Field label="Maintenance per month">
          <input name="maintenance" defaultValue={r?.maintenance ?? ""} className="input-field" inputMode="decimal" />
        </Field>
        <Field label="Rent due on (day of month)">
          <input name="rent_due_day" type="number" min={1} max={31} defaultValue={r?.rent_due_day ?? 5} className="input-field" />
        </Field>
        <Field label="Start date">
          <input
            name="start_date"
            type="date"
            required
            defaultValue={r?.start_date ?? today}
            className="input-field"
            onChange={(e) => {
              const end = e.currentTarget.form?.elements.namedItem("end_date") as HTMLInputElement | null;
              if (end && !r && e.currentTarget.value) end.value = elevenMonths(e.currentTarget.value);
            }}
          />
        </Field>
        <Field label="End date" hint="Usually 11 months. We remind you 30 and 7 days before.">
          <input name="end_date" type="date" required defaultValue={r?.end_date ?? elevenMonths(today)} className="input-field" />
        </Field>
        <Field label="Your commission">
          <input name="commission_amount" defaultValue={r?.commission_amount ?? ""} className="input-field" inputMode="decimal" placeholder="Usually one month's rent" />
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="commission_received" defaultChecked={r?.commission_received ?? false} /> Commission received
        </label>
        {r ? (
          <Field label="Status">
            <select name="status" defaultValue={r.status} className="input-field">
              <option value="active">Active</option>
              <option value="renewed">Renewed</option>
              <option value="ended">Ended</option>
            </select>
          </Field>
        ) : null}
        <Field label="Notes" wide>
          <textarea name="notes" rows={2} defaultValue={r?.notes ?? ""} className="input-field" />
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
