"use client";

import { useActionState, useRef, useState } from "react";
import { CALL_OUTCOMES, INTERACTION_KINDS } from "@/lib/leads/constants";
import { logInteraction, type ActionState } from "@/lib/leads/actions";
import { VoiceButton } from "@/components/voice-button";
import { FollowUpFields } from "./follow-up-fields";
import { submitKeepingValues } from "./submit";

/**
 * "What happened?" form: call outcome or note, plus the next follow-up, saved in one step.
 * `collapsible` shows a single "Log call" button until opened (used on the Today list).
 */
export function LogInteractionForm({ leadId, collapsible = false }: { leadId: string; collapsible?: boolean }) {
  const [open, setOpen] = useState(!collapsible);
  const [kind, setKind] = useState("call");
  const formRef = useRef<HTMLFormElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const voiceBase = useRef<string | null>(null);
  // Spoken words are added after whatever was already typed in the note.
  const onSpoken = (text: string, final: boolean) => {
    const el = noteRef.current;
    if (!el) return;
    if (voiceBase.current === null) voiceBase.current = el.value.trimEnd();
    const base = voiceBase.current;
    const spoken = text.charAt(0).toUpperCase() + text.slice(1);
    el.value = base ? `${base}${/[.!?]$/.test(base) ? " " : ". "}${spoken}` : spoken;
    if (final) voiceBase.current = null;
  };
  const [state, formAction, pending] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const result = await logInteraction(leadId, prev, fd);
    if (result.ok) {
      // Clear only after a successful save; on error the user keeps their note.
      formRef.current?.reset();
      setKind("call");
      if (collapsible) setOpen(false);
    }
    return result;
  }, {});

  if (!open) {
    return (
      <div className="flex items-center gap-3">
        <button type="button" className="btn-secondary px-3 py-1.5 text-sm" onClick={() => setOpen(true)}>
          Log call
        </button>
        {state.ok ? <span className="text-xs text-emerald-600 dark:text-emerald-400">Logged</span> : null}
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={submitKeepingValues(formAction)} className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {INTERACTION_KINDS.slice(0, 4).map((k) => (
          <label
            key={k.value}
            className={`search-chip relative cursor-pointer py-1 text-xs ${kind === k.value ? "border-[color:var(--brand)] text-[color:var(--brand)]" : ""}`}
          >
            <input
              type="radio"
              name="kind"
              value={k.value}
              checked={kind === k.value}
              onChange={() => setKind(k.value)}
              className="sr-only"
            />
            {k.label}
          </label>
        ))}
      </div>

      {kind === "call" ? (
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">How did it go?</span>
          <select name="outcome" className="input-field py-1.5 text-sm" defaultValue="">
            <option value="">Choose…</option>
            {CALL_OUTCOMES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <label className="block">
        <span className="mb-1.5 flex items-center justify-between gap-2 text-sm font-medium">
          Note
          <VoiceButton label="Speak the note" onText={onSpoken} />
        </span>
        <textarea
          ref={noteRef}
          onInput={() => (voiceBase.current = null)}
          name="note"
          rows={2}
          placeholder={kind === "call" ? "Wants east facing, will visit Sunday" : "What was said"}
          className="input-field py-1.5 text-sm"
        />
      </label>

      <FollowUpFields />

      {state.error ? <p className="text-sm text-rose-600 dark:text-rose-300">{state.error}</p> : null}

      <div className="flex gap-2">
        <button type="submit" className="btn-primary px-3 py-1.5 text-sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
        {collapsible ? (
          <button type="button" className="btn-secondary px-3 py-1.5 text-sm" onClick={() => setOpen(false)}>
            Cancel
          </button>
        ) : null}
        {!collapsible && state.ok ? <span className="self-center text-sm text-emerald-600 dark:text-emerald-400">Logged</span> : null}
      </div>
    </form>
  );
}
