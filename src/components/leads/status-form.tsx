"use client";

import { useActionState, useState } from "react";
import { changeStatus, type ActionState } from "@/lib/leads/actions";
import { LEAD_STATUSES, LOST_REASONS, type LeadStatus } from "@/lib/leads/constants";
import { submitKeepingValues } from "./submit";

export function StatusForm({ leadId, status }: { leadId: string; status: LeadStatus }) {
  const [selected, setSelected] = useState<string>(status);
  const [reason, setReason] = useState("");
  const [state, formAction, pending] = useActionState<ActionState, FormData>(changeStatus.bind(null, leadId), {});

  return (
    <form onSubmit={submitKeepingValues(formAction)} className="space-y-3">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Stage</span>
        <select name="status" value={selected} onChange={(e) => setSelected(e.target.value)} className="input-field py-1.5 text-sm">
          {LEAD_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>

      {selected === "lost" ? (
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Why was it lost?</span>
          <select name="lost_reason" required value={reason} onChange={(e) => setReason(e.target.value)} className="input-field py-1.5 text-sm">
            <option value="">Choose…</option>
            {LOST_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          {reason === "Other" ? (
            <input name="lost_reason_other" required placeholder="Reason" className="input-field mt-2 py-1.5 text-sm" />
          ) : null}
        </label>
      ) : null}

      {state.error ? <p className="text-sm text-rose-600 dark:text-rose-300">{state.error}</p> : null}

      <button type="submit" className="btn-secondary px-3 py-1.5 text-sm" disabled={pending || selected === status}>
        {pending ? "Saving…" : "Update stage"}
      </button>
    </form>
  );
}
