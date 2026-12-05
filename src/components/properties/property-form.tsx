"use client";

import { useActionState, type ReactNode } from "react";
import { submitKeepingValues } from "@/components/leads/submit";
import { formatINR } from "@/lib/format";
import type { PropertyActionState } from "@/lib/properties/actions";
import { FACINGS, FURNISHING, LISTING_PROPERTY_TYPES, PROPERTY_STATUSES } from "@/lib/properties/constants";
import type { Property, PropertyPrivate } from "@/lib/properties/queries";

type Props = {
  action: (prev: PropertyActionState, fd: FormData) => Promise<PropertyActionState>;
  property?: Property;
  owner?: PropertyPrivate | null;
  submitLabel: string;
  defaultCity?: string;
};

function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`block space-y-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-[color:var(--muted-foreground)]">{hint}</span> : null}
    </label>
  );
}

/** Price as brokers type it: 8500000 -> "85 L", 23500000 -> "2.35 Cr", 45000 -> "45000". */
function priceInput(price: number | undefined) {
  if (!price) return "";
  if (price >= 1e5) return formatINR(price).replace("₹", "");
  return String(price);
}

export function PropertyForm({ action, property: p, owner, submitLabel, defaultCity }: Props) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form onSubmit={submitKeepingValues(formAction)} className="space-y-6">
      <section className="surface-panel grid gap-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Listing</h2>
        <Field label="Title" wide hint="What a buyer would search for, e.g. “3 BHK in Prestige Lakeside, Whitefield”">
          <input name="title" required defaultValue={p?.title} className="input-field" />
        </Field>
        <Field label="For">
          <select name="listing_kind" defaultValue={p?.listing_kind ?? "sale"} className="input-field">
            <option value="sale">Sale</option>
            <option value="rent">Rent</option>
          </select>
        </Field>
        <Field label="Price" hint="Sale: 85 L or 1.2 Cr. Rent: monthly, e.g. 45000">
          <input name="price" required defaultValue={priceInput(p?.price)} className="input-field" inputMode="decimal" />
        </Field>
        <Field label="Property type">
          <select name="property_type" defaultValue={p?.property_type ?? "apartment"} className="input-field">
            {LISTING_PROPERTY_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select name="status" defaultValue={p?.status ?? "available"} className="input-field">
            {PROPERTY_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Locality">
          <input name="locality" defaultValue={p?.locality ?? ""} className="input-field" placeholder="Whitefield" />
        </Field>
        <Field label="City">
          <input name="city" required defaultValue={p?.city ?? defaultCity ?? ""} className="input-field" placeholder="Bengaluru" />
        </Field>
        <Field label="BHK">
          <input name="bedrooms" type="number" min={0} max={20} defaultValue={p?.bedrooms ?? ""} className="input-field" />
        </Field>
        <Field label="Bathrooms">
          <input name="bathrooms" type="number" min={0} max={20} defaultValue={p?.bathrooms ?? ""} className="input-field" />
        </Field>
        <Field label="Area (sq ft)">
          <input name="area_sqft" type="number" min={0} defaultValue={p?.area_sqft ?? ""} className="input-field" />
        </Field>
        <Field label="Resale or new project">
          <select name="market" defaultValue={p?.market ?? ""} className="input-field">
            <option value="">Not set</option>
            <option value="resale">Resale</option>
            <option value="new_project">New project</option>
          </select>
        </Field>
        <Field label="Description" wide>
          <textarea name="description" rows={3} defaultValue={p?.description ?? ""} className="input-field" />
        </Field>
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="is_public" defaultChecked={p?.is_public ?? true} className="mt-0.5" />
          <span>
            Show on my public site
            <span className="block text-xs text-[color:var(--muted-foreground)]">
              Only available listings are shown. Owner details are never public.
            </span>
          </span>
        </label>
      </section>

      <section className="surface-panel grid gap-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Details</h2>
        <Field label="Project / society">
          <input name="project_name" defaultValue={p?.project_name ?? ""} className="input-field" />
        </Field>
        <Field label="Tower / block">
          <input name="tower" defaultValue={p?.tower ?? ""} className="input-field" />
        </Field>
        <Field label="Floor">
          <input name="floor_number" type="number" min={0} defaultValue={p?.floor_number ?? ""} className="input-field" />
        </Field>
        <Field label="Unit number">
          <input name="unit_number" defaultValue={p?.unit_number ?? ""} className="input-field" />
        </Field>
        <Field label="Facing">
          <select name="facing" defaultValue={p?.facing ?? ""} className="input-field">
            <option value="">Not set</option>
            {FACINGS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Furnishing">
          <select name="furnishing" defaultValue={p?.furnishing ?? ""} className="input-field">
            <option value="">Not set</option>
            {FURNISHING.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Possession">
          <select name="possession" defaultValue={p?.possession ?? ""} className="input-field">
            <option value="">Not set</option>
            <option value="ready">Ready to move</option>
            <option value="under_construction">Under construction</option>
          </select>
        </Field>
        <Field label="RERA number">
          <input name="rera_number" defaultValue={p?.rera_number ?? ""} className="input-field" />
        </Field>
      </section>

      <section className="surface-panel grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <h2 className="font-semibold">Owner (private)</h2>
          <p className="text-xs text-[color:var(--muted-foreground)]">Only your team sees this. Never shown on your public site.</p>
        </div>
        <Field label="Owner name">
          <input name="owner_name" defaultValue={owner?.owner_name ?? ""} className="input-field" />
        </Field>
        <Field label="Owner phone">
          <input name="owner_phone" type="tel" defaultValue={owner?.owner_phone ?? ""} className="input-field" />
        </Field>
        <Field label="Commission %">
          <input name="commission_pct" type="number" step="0.1" min={0} max={100} defaultValue={owner?.commission_pct ?? ""} className="input-field" />
        </Field>
        <Field label="Notes about the owner" wide>
          <textarea name="owner_notes" rows={2} defaultValue={owner?.owner_notes ?? ""} className="input-field" />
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
