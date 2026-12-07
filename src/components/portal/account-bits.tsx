"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setSearchAlerts } from "@/lib/account-actions";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn-secondary text-sm"
      onClick={async () => {
        await createClient().auth.signOut();
        router.replace("/");
        router.refresh();
      }}
    >
      Sign out
    </button>
  );
}

export function AlertToggle({ id, on, label }: { id: string; on: boolean; label: string }) {
  const [pending, start] = useTransition();
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
      <input type="checkbox" defaultChecked={on} disabled={pending} onChange={(e) => start(() => setSearchAlerts(id, e.target.checked))} aria-label={`Email alerts for ${label}`} />
      Daily email
    </label>
  );
}
