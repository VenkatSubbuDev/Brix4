"use client";

import { useActionState, useState } from "react";
import { saveQualification, type ActionState } from "@/lib/leads/actions";
import {
  INTENT_LEVELS,
  LEAD_TIMELINES,
  QUALIFICATION_CHECKS,
  isQualified,
  leadScore,
  scoreBand,
  type Qualification
} from "@/lib/leads/constants";
import { submitKeepingValues } from "./submit";

/** Budget / locality / timeline / intent / money checklist with a live 0–100 score. */
export function QualificationForm({ leadId, initial }: { leadId: string; initial: Qualification }) {
  const [q, setQ] = useState<Qualification>(initial);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(saveQualification.bind(null, leadId), {});
  const score = leadScore(q);
  const qualified = isQualified(q);

  return (
    <form onSubmit={submitKeepingValues(formAction)} className="space-y-3 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Qualification</h2>
        <span className={`font-semibold ${qualified ? "text-emerald-700 dark:text-emerald-300" : "text-[color:var(--muted-foreground)]"}`}>
          {score}/100 · {qualified ? "Qualified" : scoreBand(score).label}
        </span>
      </div>
      {QUALIFICATION_CHECKS.map((c) => (
        <label key={c.key} className="flex items-start gap-2">
          <input
            type="checkbox"
            name={c.key}
            checked={q[c.key]}
            onChange={(e) => setQ({ ...q, [c.key]: e.target.checked })}
            className="mt-0.5 h-4 w-4"
          />
          <span>
            <span className="font-medium">{c.label}</span>
            <span className="block text-xs text-[color:var(--muted-foreground)]">{c.hint}</span>
          </span>
        </label>
      ))}
      <label className="block">
        <span className="mb-1 block font-medium">When do they want to move?</span>
        <select name="timeline" value={q.timeline ?? ""} onChange={(e) => setQ({ ...q, timeline: (e.target.value || null) as Qualification["timeline"] })} className="input-field py-1.5 text-sm">
          <option value="">Not asked yet</option>
          {LEAD_TIMELINES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block font-medium">How serious?</span>
        <select name="intent_level" value={q.intent_level ?? ""} onChange={(e) => setQ({ ...q, intent_level: (e.target.value || null) as Qualification["intent_level"] })} className="input-field py-1.5 text-sm">
          <option value="">Not sure yet</option>
          {INTENT_LEVELS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-[color:var(--muted-foreground)]">Qualified (60+ with budget and locality confirmed) leads are the ones you can share later.</p>
      {state.error ? <p className="text-rose-600 dark:text-rose-300">{state.error}</p> : null}
      {state.ok ? <p className="text-emerald-700 dark:text-emerald-300">{state.message}</p> : null}
      <button type="submit" className="btn-secondary px-3 py-1.5 text-sm" disabled={pending}>
        {pending ? "Saving…" : "Save qualification"}
      </button>
    </form>
  );
}
