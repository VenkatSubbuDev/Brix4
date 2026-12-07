"use client";

import { useActionState } from "react";
import { submitKeepingValues } from "@/components/leads/submit";
import { setupOwnerAccount } from "@/lib/owner-actions";

/** Name and mobile number for an owner's listings (buyers who sign in see the number). */
export function OwnerSetup({ next, name, phone, submitLabel = "Continue" }: { next?: "new"; name?: string; phone?: string | null; submitLabel?: string }) {
  const [state, action, pending] = useActionState(setupOwnerAccount, {});
  return (
    <form onSubmit={submitKeepingValues(action)} className="surface-panel max-w-md space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">Your name</span>
        <input name="name" required defaultValue={name} className="input-field" autoComplete="name" />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">Mobile number</span>
        <input name="phone" type="tel" required defaultValue={phone ?? ""} className="input-field" autoComplete="tel" placeholder="98450 12345" />
        <span className="block text-xs text-[color:var(--muted-foreground)]">Buyers call or WhatsApp you on this number. Only signed-in buyers see it.</span>
      </label>
      {state.error ? <p className="text-sm text-rose-600 dark:text-rose-300">{state.error}</p> : null}
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
