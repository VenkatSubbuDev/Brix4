"use client";

import Link from "next/link";
import { useActionState } from "react";
import { importLeads, type ActionState } from "@/lib/leads/actions";
import { LEAD_SOURCES } from "@/lib/leads/constants";
import type { TeamMember } from "@/lib/leads/queries";
import { submitKeepingValues } from "./submit";

export function ImportForm({ team, canAssign, currentUserId }: { team: TeamMember[]; canAssign: boolean; currentUserId: string }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(importLeads, {});
  const summary = state.importSummary;

  return (
    <div className="space-y-6">
      <form onSubmit={submitKeepingValues(formAction)} className="surface-panel space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">CSV file</span>
          <input name="file" type="file" accept=".csv,.tsv,.txt,text/csv" className="block text-sm" />
          <span className="mt-1 block text-xs text-[color:var(--muted-foreground)]">
            In Excel or Google Sheets: File → Download / Save as → CSV.
          </span>
        </label>

        <details>
          <summary className="cursor-pointer text-sm text-[color:var(--brand)]">Or paste rows instead</summary>
          <textarea
            name="pasted"
            rows={6}
            placeholder={"Name,Phone,Source,Notes\nSuresh Reddy,98450 12345,99acres,3 BHK Whitefield"}
            className="input-field mt-2 font-mono text-xs"
          />
        </details>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Source for rows without one</span>
            <select name="default_source" defaultValue="other" className="input-field">
              {LEAD_SOURCES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          {canAssign ? (
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Assign all to</span>
              <select name="assigned_to" defaultValue="" className="input-field">
                <option value="">Nobody yet</option>
                {team.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.userId === currentUserId ? `${m.name} (you)` : m.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>

        {state.error ? <p className="text-sm text-rose-600 dark:text-rose-300">{state.error}</p> : null}

        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Importing…" : "Import leads"}
        </button>
      </form>

      {summary ? (
        <section className="surface-panel space-y-3" aria-live="polite">
          <h2 className="font-semibold">Import result</h2>
          <ul className="space-y-1 text-sm">
            <li>
              <span className="font-semibold">{summary.added}</span> new {summary.added === 1 ? "lead" : "leads"} added
            </li>
            {summary.alreadyInBrix4 > 0 ? (
              <li>
                <span className="font-semibold">{summary.alreadyInBrix4}</span> skipped: phone number already in Brix4
              </li>
            ) : null}
            {summary.duplicatesInFile > 0 ? (
              <li>
                <span className="font-semibold">{summary.duplicatesInFile}</span> skipped: same phone number appears twice in the file
              </li>
            ) : null}
            {summary.errors.length > 0 ? (
              <li>
                <span className="font-semibold">{summary.errors.length}</span> rows not imported:
                <ul className="mt-1 max-h-48 list-disc space-y-0.5 overflow-auto pl-5 text-[color:var(--muted-foreground)]">
                  {summary.errors.map((e) => (
                    <li key={`${e.line}-${e.message}`}>
                      Line {e.line}: {e.message}
                    </li>
                  ))}
                </ul>
              </li>
            ) : null}
          </ul>
          {summary.added > 0 ? (
            <Link href="/dashboard/leads?status=new" className="btn-secondary">
              See new leads
            </Link>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
