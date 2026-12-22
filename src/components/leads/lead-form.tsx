"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { ActionState } from "@/lib/leads/actions";
import { LEAD_SOURCES, PROPERTY_TYPES } from "@/lib/leads/constants";
import type { Lead, Requirement, TeamMember } from "@/lib/leads/queries";
import { FollowUpFields } from "./follow-up-fields";
import { submitKeepingValues } from "./submit";

type Props = {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  team: TeamMember[];
  properties: { id: string; title: string }[];
  currentUserId: string;
  canAssign: boolean;
  lead?: Lead;
  requirement?: Requirement | null;
  followUpInputValue?: string; // existing follow-up as an IST datetime-local value
  submitLabel: string;
};

const toLakh = (v: number | null | undefined) => (v ? String(Number((v / 100000).toFixed(2))) : "");

export function LeadForm({ action, team, properties, currentUserId, canAssign, lead, requirement, followUpInputValue, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const r = requirement ?? null;

  return (
    <form onSubmit={submitKeepingValues(formAction)} className="space-y-6">
      <section className="surface-panel grid gap-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Contact</h2>
        <Field label="Name" required>
          <input name="full_name" required defaultValue={lead?.full_name} className="input-field" autoComplete="off" />
        </Field>
        <Field label="Phone" hint="Any format: 98450 12345, +91…">
          <input name="phone" type="tel" defaultValue={lead?.phone ?? ""} className="input-field" autoComplete="off" />
        </Field>
        <Field label="Email">
          <input name="email" type="email" defaultValue={lead?.email ?? ""} className="input-field" autoComplete="off" />
        </Field>
        <Field label="Source">
          <select name="source" defaultValue={lead?.source ?? ""} className="input-field">
            <option value="">Not known</option>
            {LEAD_SOURCES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Assigned to">
          <select
            name="assigned_to"
            defaultValue={lead ? (lead.assigned_to ?? "") : canAssign ? "" : currentUserId}
            disabled={!canAssign}
            className="input-field"
          >
            {canAssign ? <option value="">Not assigned</option> : null}
            {team.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.userId === currentUserId ? `${m.name} (you)` : m.name}
              </option>
            ))}
          </select>
          {!canAssign ? <input type="hidden" name="assigned_to" value={lead?.assigned_to ?? currentUserId} /> : null}
        </Field>
        <Field label="Interested in property">
          <select name="property_id" defaultValue={lead?.property_id ?? ""} className="input-field">
            <option value="">None yet</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <FollowUpFields
            defaultPreset={followUpInputValue ? "custom" : lead ? "none" : "1"}
            defaultCustom={followUpInputValue}
          />
        </div>
        <Field label="Notes" className="sm:col-span-2">
          <textarea name="notes" rows={3} defaultValue={lead?.notes ?? ""} className="input-field" />
        </Field>
      </section>

      <section className="surface-panel grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <h2 className="font-semibold">What they&apos;re looking for</h2>
          <p className="text-sm text-[color:var(--muted-foreground)]">Optional. Used later to match them with your listings.</p>
        </div>
        <Field label="Rent or buy">
          <select name="intent" defaultValue={r?.intent ?? "rent"} className="input-field">
            <option value="rent">Rent</option>
            <option value="buy">Buy</option>
          </select>
        </Field>
        <Field label="Possession">
          <select name="possession" defaultValue={r?.possession ?? "any"} className="input-field">
            <option value="any">Any</option>
            <option value="ready">Ready to move</option>
            <option value="under_construction">Under construction</option>
          </select>
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1.5 text-sm font-medium">Property type</legend>
          <div className="flex flex-wrap gap-3 text-sm">
            {PROPERTY_TYPES.map((t) => (
              <label key={t.value} className="flex items-center gap-1.5">
                <input type="checkbox" name="property_types" value={t.value} defaultChecked={r?.property_types.includes(t.value)} />
                {t.label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="BHK">
          <div className="flex items-center gap-2">
            <input name="bhk_min" type="number" min={0} max={10} placeholder="From" defaultValue={r?.bhk_min ?? ""} className="input-field" />
            <span className="text-[color:var(--muted-foreground)]">–</span>
            <input name="bhk_max" type="number" min={0} max={10} placeholder="To" defaultValue={r?.bhk_max ?? ""} className="input-field" />
          </div>
        </Field>
        <Field label="Budget (₹ lakh)" hint="1 Cr = 100 lakh. For rent, enter monthly rent in lakh, e.g. 0.45">
          <div className="flex items-center gap-2">
            <input name="budget_min_lakh" type="number" min={0} step="any" placeholder="From" defaultValue={toLakh(r?.budget_min)} className="input-field" />
            <span className="text-[color:var(--muted-foreground)]">–</span>
            <input name="budget_max_lakh" type="number" min={0} step="any" placeholder="To" defaultValue={toLakh(r?.budget_max)} className="input-field" />
          </div>
        </Field>
        <Field label="Localities" hint="Separate with commas" className="sm:col-span-2">
          <input name="localities" defaultValue={r?.localities.join(", ") ?? ""} placeholder="Whitefield, Varthur" className="input-field" />
        </Field>
      </section>

      {state.error ? (
        <p className="text-sm text-rose-600 dark:text-rose-300">
          {state.error}{" "}
          {state.existingLeadId ? (
            <Link href={`/dashboard/leads/${state.existingLeadId}`} className="font-medium underline">
              Open that lead
            </Link>
          ) : null}
        </p>
      ) : null}
      {state.ok && state.message ? <p className="text-sm text-emerald-600 dark:text-emerald-400">{state.message}</p> : null}

      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}

function Field({
  label,
  hint,
  required,
  className = "",
  children
}: {
  label: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-medium">
        {label}
        {required ? <span className="text-rose-600"> *</span> : null}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-[color:var(--muted-foreground)]">{hint}</span> : null}
    </label>
  );
}
