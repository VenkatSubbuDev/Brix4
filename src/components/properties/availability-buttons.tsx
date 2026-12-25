"use client";

import { useState, useTransition } from "react";
import { Check, KeyRound, RotateCcw } from "lucide-react";
import { CHOICE_LABELS, availabilityState, istToday, type AvailabilityChoice, type AvailabilityFields } from "@/lib/properties/availability";

export type SetAvailability = (id: string, choice: AvailabilityChoice, freeFrom?: string) => Promise<{ error?: string }>;

const ICONS = { still: Check, sold: KeyRound, rented: KeyRound, show: RotateCcw };

/** Where a listing stands, with one-tap answers: Still available, Mark rented or sold, Show again. */
export function AvailabilityButtons({ id, listing, action }: { id: string; listing: AvailabilityFields; action: SetAvailability }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [renting, setRenting] = useState(false);
  const [freeFrom, setFreeFrom] = useState("");
  const s = availabilityState(listing);

  function choose(choice: AvailabilityChoice, date?: string) {
    if (choice === "rented" && !renting) return setRenting(true);
    if (choice === "sold" && !window.confirm("Mark as sold? It comes off Brix4. You can show it again any time.")) return;
    setError(null);
    start(async () => {
      const res = await action(id, choice, date);
      if (res.error) setError(res.error);
      else setRenting(false);
    });
  }

  if (!s.choices.length) return null;
  return (
    <div className="space-y-2">
      {s.ask ? <p className="text-sm font-medium text-amber-800 dark:text-amber-200">{listing.is_public ? "Is this still available?" : "Hidden from buyers"}</p> : null}
      {s.note ? <p className="text-xs text-[color:var(--muted-foreground)]">{s.note}</p> : null}
      {renting ? (
        <div className="space-y-2 rounded-lg border border-[color:var(--border)] p-3">
          <label className="block space-y-1 text-sm">
            <span className="font-medium">When will it be free again? (optional)</span>
            <input type="date" min={istToday()} value={freeFrom} onChange={(e) => setFreeFrom(e.target.value)} className="input-field" />
            <span className="block text-xs text-[color:var(--muted-foreground)]">We ask you before that day whether to show it again.</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => choose("rented", freeFrom)} className="btn-primary px-3 py-1.5 text-sm">
              {pending ? "Saving…" : "Mark rented"}
            </button>
            <button type="button" onClick={() => setRenting(false)} className="btn-secondary px-3 py-1.5 text-sm">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {s.choices.map((c, i) => {
            const Icon = ICONS[c];
            return (
              <button key={c} type="button" disabled={pending} onClick={() => choose(c)} className={`${i === 0 && s.ask ? "btn-primary" : "btn-secondary"} px-3 py-1.5 text-sm`}>
                <Icon className="h-4 w-4" /> {CHOICE_LABELS[c]}
              </button>
            );
          })}
        </div>
      )}
      {error ? <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{error}</p> : null}
    </div>
  );
}
