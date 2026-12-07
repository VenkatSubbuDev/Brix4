"use client";

import { useActionState, useRef, useState, type ReactNode } from "react";
import { FileText, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { submitKeepingValues } from "@/components/leads/submit";
import { LocationFields } from "@/components/location-fields";
import { formatINR } from "@/lib/format";
import { PROJECT_STAGES } from "@/lib/projects/constants";
import type { ProjectActionState } from "@/lib/projects/actions";
import type { Project, UnitType } from "@/lib/projects/queries";
import { AMENITIES } from "@/lib/properties/constants";
import { createClient } from "@/lib/supabase/client";

function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`block space-y-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-[color:var(--muted-foreground)]">{hint}</span> : null}
    </label>
  );
}

const money = (v: number | null) => (v ? (v >= 1e5 ? formatINR(v).replace("₹", "") : String(v)) : "");
const EMPTY_UNIT: UnitType = { bhk: null, area_min: null, area_max: null, price_min: null, price_max: null };

export function ProjectForm({
  action,
  project: p,
  submitLabel,
  defaultCity,
  defaultState
}: {
  action: (prev: ProjectActionState, fd: FormData) => Promise<ProjectActionState>;
  project?: Project;
  submitLabel: string;
  defaultCity?: string;
  defaultState?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [units, setUnits] = useState<(UnitType & { key: number })[]>(() =>
    (p?.unit_types?.length ? p.unit_types : [EMPTY_UNIT]).map((u, i) => ({ ...u, key: i }))
  );

  return (
    <form onSubmit={submitKeepingValues(formAction)} className="space-y-6">
      <section className="surface-panel grid gap-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Project</h2>
        <Field label="Project name">
          <input name="name" required maxLength={160} defaultValue={p?.name} placeholder="Prestige Lakeside Habitat" className="input-field" />
        </Field>
        <Field label="Builder">
          <input name="builder" maxLength={160} defaultValue={p?.builder ?? ""} placeholder="Prestige Group" className="input-field" />
        </Field>
        <LocationFields city={p?.city ?? defaultCity} state={p?.state ?? defaultState} locality={p?.locality} cityRequired />
        <Field label="RERA number">
          <input name="rera_number" maxLength={80} defaultValue={p?.rera_number ?? ""} className="input-field" />
        </Field>
        <Field label="Stage">
          <select name="stage" defaultValue={p?.stage ?? "under_construction"} className="input-field">
            {PROJECT_STAGES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Possession">
          <input name="possession_date" type="month" defaultValue={p?.possession_date?.slice(0, 7) ?? ""} className="input-field" />
        </Field>
        <Field label="Total units">
          <input name="total_units" inputMode="numeric" defaultValue={p?.total_units ?? ""} className="input-field" />
        </Field>
        <Field label="Land (acres)">
          <input name="land_acres" inputMode="decimal" defaultValue={p?.land_acres ?? ""} className="input-field" />
        </Field>
        <Field label="About the project" wide>
          <textarea name="description" rows={4} maxLength={5000} defaultValue={p?.description ?? ""} className="input-field" />
        </Field>
      </section>

      <section className="surface-panel space-y-3">
        <h2 className="font-semibold">Unit types and prices</h2>
        <p className="text-xs text-[color:var(--muted-foreground)]">One row per configuration. Prices like 85 L or 1.2 Cr.</p>
        <div className="space-y-2">
          {units.map((u, i) => (
            <div key={u.key} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[70px_1fr_1fr_1fr_1fr_36px]">
              <Field label="BHK">
                <input name="unit_bhk" inputMode="numeric" defaultValue={u.bhk ?? ""} className="input-field" />
              </Field>
              <Field label="Area from (sq ft)">
                <input name="unit_area_min" inputMode="numeric" defaultValue={u.area_min ?? ""} className="input-field" />
              </Field>
              <Field label="Area to">
                <input name="unit_area_max" inputMode="numeric" defaultValue={u.area_max ?? ""} className="input-field" />
              </Field>
              <Field label="Price from">
                <input name="unit_price_min" defaultValue={money(u.price_min)} className="input-field" />
              </Field>
              <Field label="Price to">
                <input name="unit_price_max" defaultValue={money(u.price_max)} className="input-field" />
              </Field>
              <button type="button" onClick={() => setUnits(units.filter((_, j) => j !== i))} aria-label={`Remove row ${i + 1}`} className="icon-btn mb-1">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        {units.length < 20 ? (
          <button type="button" onClick={() => setUnits([...units, { ...EMPTY_UNIT, key: Date.now() }])} className="btn-secondary inline-flex items-center gap-1 text-sm">
            <Plus className="h-4 w-4" /> Add unit type
          </button>
        ) : null}
      </section>

      <section className="surface-panel space-y-3">
        <h2 className="font-semibold">Amenities</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {AMENITIES.map((a) => (
            <label key={a.value} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="amenities" value={a.value} defaultChecked={p?.amenities?.includes(a.value)} /> {a.label}
            </label>
          ))}
        </div>
      </section>

      <section className="surface-panel grid gap-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Links</h2>
        <Field label="Video" hint="YouTube or Google Drive link">
          <input name="video_url" type="url" defaultValue={p?.video_url ?? ""} placeholder="https://" className="input-field" />
        </Field>
        <Field label="Brochure link" hint="Or upload a PDF after saving">
          <input name="brochure_url" type="url" defaultValue={p?.brochure_url ?? ""} placeholder="https://" className="input-field" />
        </Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="is_public" defaultChecked={p?.is_public ?? true} /> Show on brix4.com
        </label>
      </section>

      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Saving…" : submitLabel}
        </button>
        {state.error ? <p className="text-sm text-rose-600 dark:text-rose-300">{state.error}</p> : null}
        {state.message ? <p className="text-sm text-emerald-700 dark:text-emerald-300">{state.message}</p> : null}
      </div>
    </form>
  );
}

/** Upload a brochure PDF (up to 15 MB) to the agency's media folder and save its link on the project. */
export function BrochureUpload({ orgId, projectId, url }: { orgId: string; projectId: string; url: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (file.type !== "application/pdf") return setError("Pick a PDF file.");
    if (file.size > 15 * 1024 * 1024) return setError("The PDF is larger than 15 MB.");
    setBusy(true);
    try {
      const supabase = createClient();
      const path = `${orgId}/projects/${projectId}/brochure-${Date.now()}.pdf`;
      const { error: upError } = await supabase.storage.from("property-media").upload(path, file, { contentType: "application/pdf" });
      if (upError) throw upError;
      const link = supabase.storage.from("property-media").getPublicUrl(path).data.publicUrl;
      const { error: saveError } = await supabase.from("projects").update({ brochure_url: link }).eq("id", projectId);
      if (saveError) throw saveError;
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface-panel space-y-2">
      <h2 className="font-semibold">Brochure</h2>
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-[color:var(--brand)]">
          <FileText className="h-4 w-4" /> Open brochure
        </a>
      ) : (
        <p className="text-sm text-[color:var(--muted-foreground)]">No brochure yet.</p>
      )}
      <div>
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="btn-secondary text-sm">
          {busy ? "Uploading…" : url ? "Replace with a PDF" : "Upload PDF"}
        </button>
        <input ref={input} type="file" accept="application/pdf" hidden onChange={(e) => upload(e.target.files?.[0])} />
      </div>
      {error ? <p className="text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
    </section>
  );
}
