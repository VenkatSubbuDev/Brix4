"use client";

import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { submitKeepingValues } from "@/components/leads/submit";
import type { InquiryState } from "@/lib/inquiry-actions";
import { submitPortalInquiry } from "@/lib/portal-actions";

export function ContactAgentForm({ propertyId, agencyName, defaultMessage, name, phone }: { propertyId: string; agencyName: string; defaultMessage: string; name: string; phone: string }) {
  const [state, action, pending] = useActionState<InquiryState, FormData>(submitPortalInquiry.bind(null, propertyId), {});

  if (state.ok) {
    return (
      <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Sent to {agencyName}. They&apos;ll call you shortly.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submitKeepingValues(action)} className="space-y-2.5">
      <input name="name" required defaultValue={name} placeholder="Your name" aria-label="Your name" className="input-field" autoComplete="name" />
      <input name="phone" required type="tel" inputMode="tel" defaultValue={phone} placeholder="Mobile number" aria-label="Mobile number" className="input-field" autoComplete="tel" />
      <textarea name="message" rows={3} defaultValue={defaultMessage} aria-label="Message" className="input-field" />
      <input name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {state.error ? <p className="text-sm text-rose-600">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="btn-primary w-full justify-center">
        {pending ? "Sending…" : "Get a call back"}
      </button>
      <p className="text-xs text-[color:var(--muted-foreground)]">Your number goes only to this agent.</p>
    </form>
  );
}
