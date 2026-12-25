"use client";

import { useActionState, useEffect } from "react";
import { submitKeepingValues } from "@/components/leads/submit";
import { saveMyDetails, type DetailsState } from "@/lib/viewer-actions";

/** Name and mobile number, asked once after sign-in and again only if someone taps Call without them. */
export function DetailsForm({ name, phone, onSaved, submitLabel = "Save" }: { name: string; phone: string; onSaved: () => void; submitLabel?: string }) {
  const [state, action, pending] = useActionState<DetailsState, FormData>(saveMyDetails, {});
  useEffect(() => {
    if (state.ok) onSaved();
  }, [state, onSaved]);
  return (
    <form onSubmit={submitKeepingValues(action)} className="space-y-2.5">
      <input name="name" required defaultValue={name} placeholder="Your name" aria-label="Your name" className="input-field" autoComplete="name" />
      <input name="phone" required type="tel" inputMode="tel" defaultValue={phone} placeholder="Mobile number" aria-label="Mobile number" className="input-field" autoComplete="tel" />
      {state.error ? <p className="text-sm text-rose-600">{state.error}</p> : null}
      <button type="submit" disabled={pending || state.ok} className="btn-primary w-full justify-center">
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
