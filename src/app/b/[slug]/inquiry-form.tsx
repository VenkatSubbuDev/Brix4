"use client";

import { useActionState } from "react";
import { submitKeepingValues } from "@/components/leads/submit";
import { submitInquiry, type InquiryState } from "@/lib/inquiry-actions";

export function InquiryForm({ slug, properties }: { slug: string; properties: { id: string; title: string }[] }) {
  const [state, action, pending] = useActionState<InquiryState, FormData>(submitInquiry.bind(null, slug), {});

  if (state.ok) {
    return (
      <div className="surface-panel text-center">
        <p className="font-semibold">Thanks! We&apos;ll call you shortly.</p>
        <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">You can also message us on WhatsApp any time.</p>
      </div>
    );
  }

  return (
    <form id="enquire" onSubmit={submitKeepingValues(action)} className="surface-panel space-y-3">
      <h2 className="font-semibold">Ask about a property</h2>
      <input name="name" required placeholder="Your name" className="input-field" autoComplete="name" />
      <input name="phone" required type="tel" placeholder="Mobile number" className="input-field" autoComplete="tel" />
      {properties.length ? (
        <select name="property_id" defaultValue="" className="input-field">
          <option value="">Any property</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      ) : null}
      <textarea name="message" rows={3} placeholder="What are you looking for? (optional)" className="input-field" />
      <input name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {state.error ? <p className="text-sm text-rose-600">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="btn-primary w-full justify-center">
        {pending ? "Sending…" : "Request a call back"}
      </button>
    </form>
  );
}
