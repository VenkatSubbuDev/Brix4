"use client";

import { useState, useTransition } from "react";
import { launchSite } from "@/lib/admin-actions";

// Two steps so a stray tap can't launch: a grown-up gets it ready, then one tap on the big button.
export function LaunchButton() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div>
      <h2 className="font-heading text-2xl font-semibold">Launch Brix4</h2>
      <p className="mt-2 text-sm text-[color:var(--muted-foreground)]">
        Right now brix4.com, agency sites and agent sign-up show &quot;Coming soon&quot;. One tap opens them to everyone, for good.
      </p>
      <label className="mt-6 inline-flex items-center gap-2 text-sm">
        <input type="checkbox" checked={ready} onChange={(e) => setReady(e.target.checked)} />
        Ready to launch
      </label>
      <button
        type="button"
        disabled={!ready || pending}
        onClick={() =>
          start(async () => {
            setError(null);
            try {
              await launchSite();
            } catch (e) {
              setError((e as Error).message);
            }
          })
        }
        className="btn-primary mx-auto mt-6 flex h-40 w-40 items-center justify-center rounded-full text-2xl font-semibold shadow-lg"
      >
        {pending ? "…" : "Launch"}
      </button>
      {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
