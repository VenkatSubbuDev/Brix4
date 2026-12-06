"use client";

import { useActionState, useState } from "react";
import { scheduleVisit, updateVisit, type VisitState } from "@/lib/visits/actions";
import { FEEDBACK } from "@/lib/visits/constants";

export function ScheduleVisitForm({
  leadId,
  properties,
  defaultPropertyId
}: {
  leadId: string;
  properties: { id: string; title: string }[];
  defaultPropertyId?: string | null;
}) {
  const [state, action, pending] = useActionState(scheduleVisit.bind(null, leadId), {} as VisitState);
  return (
    <form action={action} className="space-y-3">
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">When</span>
        <input name="scheduled_for" type="datetime-local" required className="input-field" />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">Property</span>
        <select name="property_id" defaultValue={defaultPropertyId ?? ""} className="input-field">
          <option value="">Not decided</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">Note</span>
        <input name="notes" className="input-field" placeholder="Meet at the gate, bring keys from security" />
      </label>
      <button type="submit" className="btn-primary w-full justify-center" disabled={pending}>
        {pending ? "Saving…" : "Schedule visit"}
      </button>
      {state.error ? <p className="text-sm text-rose-600 dark:text-rose-300">{state.error}</p> : null}
      {state.message ? <p className="text-sm text-emerald-700 dark:text-emerald-300">{state.message}</p> : null}
    </form>
  );
}

/** Done (with how the buyer felt), no-show or cancel. */
export function VisitOutcomeForm({ visitId }: { visitId: string }) {
  const [state, action, pending] = useActionState(updateVisit, {} as VisitState);
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary px-2.5 py-1 text-xs" onClick={() => setOpen(true)}>
          Mark done
        </button>
        <form action={action} className="contents">
          <input type="hidden" name="id" value={visitId} />
          <button type="submit" name="status" value="no_show" className="btn-secondary px-2.5 py-1 text-xs" disabled={pending}>
            No-show
          </button>
          <button type="submit" name="status" value="cancelled" className="btn-secondary px-2.5 py-1 text-xs" disabled={pending}>
            Cancel
          </button>
        </form>
        {state.error ? <p className="text-xs text-rose-600">{state.error}</p> : null}
      </div>
    );
  }
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={visitId} />
      <input type="hidden" name="status" value="completed" />
      <div className="flex flex-wrap gap-3 text-sm">
        {FEEDBACK.map((f, i) => (
          <label key={f.value} className="flex items-center gap-1.5">
            <input type="radio" name="feedback" value={f.value} defaultChecked={i === 0} /> {f.label}
          </label>
        ))}
      </div>
      <input name="feedback_reason" className="input-field py-1.5 text-sm" placeholder="What they said: price high, wants higher floor…" />
      <div className="flex gap-2">
        <button type="submit" className="btn-primary px-2.5 py-1 text-xs" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
        <button type="button" className="btn-secondary px-2.5 py-1 text-xs" onClick={() => setOpen(false)}>
          Back
        </button>
      </div>
      {state.error ? <p className="text-xs text-rose-600">{state.error}</p> : null}
    </form>
  );
}
