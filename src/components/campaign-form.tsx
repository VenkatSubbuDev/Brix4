"use client";

import { useActionState, useEffect, useRef } from "react";
import { submitKeepingValues } from "@/components/leads/submit";
import { addCampaign, type CampaignState } from "@/lib/campaign-actions";
import { CAMPAIGN_SOURCES } from "@/lib/campaign-sources";
import { labelFor } from "@/lib/leads/constants";

export function CampaignForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(addCampaign, {} as CampaignState);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} onSubmit={submitKeepingValues(action)} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="block space-y-1.5 sm:col-span-2 lg:col-span-1">
        <span className="text-sm font-medium">Name</span>
        <input name="title" required maxLength={120} placeholder="Diwali 99acres premium" className="input-field" />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">Leads come from</span>
        <select name="source" required defaultValue="" className="input-field">
          <option value="" disabled>
            Pick a source
          </option>
          {CAMPAIGN_SOURCES.map((s) => (
            <option key={s} value={s}>
              {labelFor("source", s)}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">Amount spent (₹)</span>
        <input name="budget" inputMode="decimal" placeholder="15000 or 1.5 lakh" className="input-field" />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">Started</span>
        <input name="started_on" type="date" required defaultValue={today} className="input-field" />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">Ended (leave empty if running)</span>
        <input name="ended_on" type="date" className="input-field" />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">Notes</span>
        <input name="notes" maxLength={1000} placeholder="Optional" className="input-field" />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Adding…" : "Add campaign"}
        </button>
        {state.error ? <p className="text-sm text-rose-600 dark:text-rose-300">{state.error}</p> : null}
        {state.message ? <p className="text-sm text-emerald-700 dark:text-emerald-300">{state.message}</p> : null}
      </div>
    </form>
  );
}
