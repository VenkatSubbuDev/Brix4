"use client";

import { useActionState } from "react";
import { PLANS, SUBSCRIPTION_STATUSES } from "@/lib/admin-constants";
import { updateSubscription, type AdminState } from "@/lib/admin-actions";

export function SubscriptionForm({
  orgId,
  plan,
  status,
  planEndsAt,
  notes
}: {
  orgId: string;
  plan: string;
  status: string;
  planEndsAt: string | null;
  notes: string | null;
}) {
  const [state, formAction, pending] = useActionState<AdminState, FormData>(updateSubscription, {});
  // <input type="date"> wants YYYY-MM-DD in India time.
  const endsOn = planEndsAt ? new Date(planEndsAt).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "";

  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-3">
      <input type="hidden" name="org_id" value={orgId} />
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Plan</span>
        <select name="plan" defaultValue={plan} className="input-field">
          {PLANS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Status</span>
        <select name="subscription_status" defaultValue={status} className="input-field">
          {SUBSCRIPTION_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">Paid until</span>
        <input type="date" name="plan_ends_at" defaultValue={endsOn} className="input-field" />
      </label>
      <label className="block sm:col-span-3">
        <span className="mb-1.5 block text-sm font-medium">Notes (only admins see these)</span>
        <textarea name="admin_notes" defaultValue={notes ?? ""} rows={2} className="input-field" placeholder="Paid ₹2,999 by UPI on 1 Dec" />
      </label>
      <div className="flex items-center gap-3 sm:col-span-3">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Saving..." : "Save subscription"}
        </button>
        {state.error ? <p className="text-sm text-rose-600 dark:text-rose-300">{state.error}</p> : null}
        {state.ok ? <p className="text-sm text-emerald-600 dark:text-emerald-300">Saved.</p> : null}
      </div>
      <p className="text-xs text-[color:var(--muted-foreground)] sm:col-span-3">
        Suspended agencies can still sign in but see a &quot;paused&quot; message, and their public site goes offline.
      </p>
    </form>
  );
}
