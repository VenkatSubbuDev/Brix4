"use client";

import { useActionState } from "react";
import { acceptInvite } from "@/lib/team-actions";

export function AcceptInviteForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(acceptInvite, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="token" value={token} />
      <button type="submit" className="btn-primary w-full justify-center" disabled={pending}>
        {pending ? "Joining…" : "Join the team"}
      </button>
      {state.error ? <p className="text-sm text-rose-600 dark:text-rose-300">{state.error}</p> : null}
    </form>
  );
}
