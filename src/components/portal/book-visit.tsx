"use client";

import { useActionState } from "react";
import { CalendarCheck } from "lucide-react";
import { submitKeepingValues } from "@/components/leads/submit";
import { bookPortalVisit, type VisitBookingState } from "@/lib/portal-actions";

const TIMES = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00"];
const timeLabel = (t: string) => {
  const h = Number(t.slice(0, 2));
  return `${h > 12 ? h - 12 : h}:00 ${h >= 12 ? "pm" : "am"}`;
};

/** Pick a day (next 14) and an hour; the agency gets a lead and a scheduled visit. */
export function BookVisitForm({ propertyId, days, defaultName, defaultPhone }: { propertyId: string; days: { value: string; label: string }[]; defaultName?: string; defaultPhone?: string }) {
  const [state, action, pending] = useActionState<VisitBookingState, FormData>(bookPortalVisit.bind(null, propertyId), {});

  if (state.ok) {
    return (
      <p className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
        <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0" />
        Visit requested{state.when ? ` for ${state.when}` : ""}. They&apos;ll call to confirm.
      </p>
    );
  }
  return (
    <form onSubmit={submitKeepingValues(action)} className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2">
        <select name="day" required aria-label="Day" className="input-field" defaultValue={days[1]?.value}>
          {days.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
        <select name="time" required aria-label="Time" className="input-field" defaultValue="11:00">
          {TIMES.map((t) => (
            <option key={t} value={t}>
              {timeLabel(t)}
            </option>
          ))}
        </select>
      </div>
      <input name="name" required defaultValue={defaultName} placeholder="Your name" aria-label="Your name" className="input-field" autoComplete="name" />
      <input name="phone" required type="tel" inputMode="tel" defaultValue={defaultPhone} placeholder="Mobile number" aria-label="Mobile number" className="input-field" autoComplete="tel" />
      <input name="message" placeholder="Anything they should know (optional)" aria-label="Note" className="input-field" />
      <input name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {state.error ? <p className="text-sm text-rose-600">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="btn-secondary w-full justify-center">
        {pending ? "Booking…" : "Request this visit"}
      </button>
    </form>
  );
}
