"use client";

import { useActionState, useState, type ReactNode } from "react";
import { submitKeepingValues } from "@/components/leads/submit";
import { AddressFields } from "@/components/address-fields";
import { formatINR } from "@/lib/format";
import type { PropertyActionState } from "@/lib/properties/actions";
import { AMENITIES, FACINGS, FURNISHING, LISTING_PROPERTY_TYPES, PARKING, PG_FOR, PROPERTY_STATUSES, ROOM_SHARING, isSharedLiving } from "@/lib/properties/constants";
import type { Property, PropertyPrivate } from "@/lib/properties/queries";

type Props = {
  action: (prev: PropertyActionState, fd: FormData) => Promise<PropertyActionState>;
  property?: Property;
  owner?: PropertyPrivate | null;
  submitLabel: string;
  defaultCity?: string;
  defaultState?: string;
  /** The agency's new projects, for linking a listing to its project page. */
  projects?: { id: string; name: string }[];
  /** "owner": a private owner posting on brix4.com (no team-only owner section). */
  variant?: "agent" | "owner";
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

export function PropertyForm({ action, property: p, owner, submitLabel, defaultCity, defaultState, projects, variant = "agent" }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const [type, setType] = useState<string>(p?.property_type ?? "apartment");

  return (
    <form onSubmit={submitKeepingValues(formAction)} className="space-y-6">
      <section className="surface-panel grid gap-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Listing</h2>
        <Field label="Title" wide hint="What a buyer would search for, e.g. “3 BHK in Prestige Lakeside, Whitefield”">
          <input name="title" required defaultValue={p?.title} className="input-field" />
        </Field>
        <Field label="For">
          <select name="listing_kind" defaultValue={p?.listing_kind ?? "rent"} className="input-field">
            <option value="rent">Rent</option>
            <option value="sale">Sale</option>
          </select>
        </Field>
        <Field label="Price" hint={
            type === "pg_hostel"
              ? "Monthly rent for one bed, from the lowest, e.g. 8000"
              : type === "shared_room"
                ? "Monthly rent one person pays, e.g. 12000"
                : "Sale: 85 L or 1.2 Cr. Rent: monthly, e.g. 45000"
          }>
          <input name="price" required defaultValue={priceInput(p?.price)} className="input-field" inputMode="decimal" />
        </Field>
        <Field label="Property type">
          <select name="property_type" value={type} onChange={(e) => setType(e.target.value)} className="input-field">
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
        {isSharedLiving(type) ? (
          <>
            <Field label="Who it's for">
              <select name="pg_for" defaultValue={p?.pg_for ?? ""} className="input-field">
                <option value="">Not set</option>
                {PG_FOR.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Meals">
              <select name="meals_included" defaultValue={p?.meals_included == null ? "" : p.meals_included ? "yes" : "no"} className="input-field">
                <option value="">Not set</option>
                <option value="yes">Included in the rent</option>
                <option value="no">Not included</option>
              </select>
            </Field>
            <fieldset className="sm:col-span-2">
              <legend className="text-sm font-medium">Rooms you offer</legend>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                {ROOM_SHARING.map((s) => (
                  <label key={s.value} className="flex items-center gap-2">
                    <input type="checkbox" name="room_sharing" value={s.value} defaultChecked={p?.room_sharing?.includes(s.value)} />
                    {s.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </>
        ) : null}
        <Field label="Available from" hint="Leave empty if it's free now. If a tenant is leaving in two months, put that day: buyers see it, and can plan.">
          <input name="available_from" type="date" defaultValue={p?.available_from ?? ""} className="input-field" />
        </Field>
        <AddressFields state={p?.state ?? defaultState} district={p?.district} city={p?.city ?? defaultCity} locality={p?.locality} pinned={p?.latitude != null} />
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
          {variant === "owner" ? (
            <span>
              Show on brix4.com
              <span className="block text-xs text-[color:var(--muted-foreground)]">
                Signed-in buyers can call or WhatsApp you. Your number is hidden from visitors who aren&apos;t signed in.
              </span>
            </span>
          ) : (
            <span>
              Show on my public site and brix4.com
              <span className="block text-xs text-[color:var(--muted-foreground)]">
                Buyers can call or WhatsApp you from it. Only available listings are shown; owner details are never public.
              </span>
            </span>
          )}
        </label>
      </section>

      <section className="surface-panel grid gap-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Details</h2>
        <Field label="Project / society">
          <input name="project_name" defaultValue={p?.project_name ?? ""} className="input-field" />
        </Field>
        {projects?.length ? (
          <Field label="Part of your new project" hint="Shows this listing on the project's page">
            <select name="project_id" defaultValue={p?.project_id ?? ""} className="input-field">
              <option value="">None</option>
              {projects.map((pr) => (
                <option key={pr.id} value={pr.id}>
                  {pr.name}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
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
          <h2 className="font-semibold">Amenities and extras</h2>
          <p className="text-xs text-[color:var(--muted-foreground)]">Buyers filter by these on brix4.com, so listings with them show up in more searches.</p>
        </div>
        <fieldset className="sm:col-span-2">
          <legend className="sr-only">Amenities</legend>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
            {AMENITIES.map((a) => (
              <label key={a.value} className="flex items-center gap-2">
                <input type="checkbox" name="amenities" value={a.value} defaultChecked={p?.amenities?.includes(a.value)} />
                {a.label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Parking">
          <select name="parking" defaultValue={p?.parking ?? ""} className="input-field">
            <option value="">Not set</option>
            {PARKING.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Maintenance per month" hint="e.g. 3500">
          <input name="maintenance_monthly" defaultValue={p?.maintenance_monthly ?? ""} className="input-field" inputMode="decimal" />
        </Field>
        <Field label="Security deposit" hint="For rentals, e.g. 2 L or 150000">
          <input name="deposit" defaultValue={priceInput(p?.deposit ?? undefined)} className="input-field" inputMode="decimal" />
        </Field>
        <Field label="Pets allowed">
          <select name="pets_allowed" defaultValue={p?.pets_allowed == null ? "" : p.pets_allowed ? "yes" : "no"} className="input-field">
            <option value="">Not set</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </Field>
        <Field label="Video tour link" hint="YouTube or Google Drive link, starting with https://">
          <input name="video_url" type="url" defaultValue={p?.video_url ?? ""} className="input-field" placeholder="https://youtu.be/…" />
        </Field>
      </section>

      {variant === "owner" ? null : (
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

      )}

      {state.error ? <p className="text-sm text-rose-600 dark:text-rose-300">{state.error}</p> : null}
      {state.message ? <p className="text-sm text-emerald-700 dark:text-emerald-300">{state.message}</p> : null}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
