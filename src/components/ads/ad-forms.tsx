"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { submitKeepingValues } from "@/components/leads/submit";
import { createAd, reviewAd, withdrawAd, type AdState } from "@/lib/ads/actions";

export type AdOption = { value: string; label: string; city: string };

/** What to advertise, where, and for how long. */
export function AdForm({
  listings,
  projects,
  agency,
  cities,
  durations
}: {
  listings: AdOption[];
  projects: AdOption[];
  agency: AdOption;
  cities: string[];
  durations: { value: string; label: string; note: string }[];
}) {
  const [state, action, pending] = useActionState(createAd, {} as AdState);
  const form = useRef<HTMLFormElement>(null);
  const first = listings[0] ?? projects[0] ?? agency;
  const [target, setTarget] = useState(first.value);
  const [city, setCity] = useState(first.city);
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  const groups = [
    { label: "A listing", options: listings },
    { label: "A project", options: projects },
    { label: "Your agency", options: [agency] }
  ].filter((g) => g.options.length);

  function pick(value: string) {
    setTarget(value);
    setCity(groups.flatMap((g) => g.options).find((o) => o.value === value)?.city ?? "");
  }

  return (
    <form ref={form} onSubmit={submitKeepingValues(action)} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">What to advertise</span>
          <select name="target" value={target} onChange={(e) => pick(e.target.value)} className="input-field">
            {groups.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Show it to people searching in</span>
          <input name="city" required maxLength={80} list="ad-cities" value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className="input-field" />
          <datalist id="ad-cities">
            {cities.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        {target.startsWith("agency") ? (
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Who should see it</span>
            <select name="audience" defaultValue="" className="input-field">
              <option value="">Buyers and renters</option>
              <option value="sale">Buyers</option>
              <option value="rent">Renters</option>
            </select>
          </label>
        ) : null}
      </div>
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">How long</legend>
        <div className="flex flex-wrap gap-2">
          {durations.map((d, i) => (
            <label key={d.value} className="flex cursor-pointer items-start gap-2 rounded-lg border border-[color:var(--border)] px-3 py-2 text-sm has-[:checked]:border-[color:var(--brand)] has-[:checked]:bg-[color:var(--surface-muted)]">
              <input type="radio" name="product" value={d.value} defaultChecked={i === 0} className="mt-1" />
              <span>
                <span className="block font-semibold">{d.label}</span>
                <span className="block text-xs text-[color:var(--muted-foreground)]">{d.note}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Sending…" : "Send for approval"}
        </button>
        <span className="text-xs text-[color:var(--muted-foreground)]">You pay nothing until Brix4 approves the ad.</span>
        {state.error ? <p className="text-sm text-rose-600 dark:text-rose-300">{state.error}</p> : null}
        {state.ok ? <p className="text-sm text-emerald-700 dark:text-emerald-300">Sent. We&apos;ll tell you when it&apos;s approved.</p> : null}
      </div>
    </form>
  );
}

export function WithdrawAd({ id, title }: { id: string; title: string }) {
  const [state, action, pending] = useActionState(withdrawAd, {} as AdState);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} aria-label={`Remove the ad for ${title}`} className="text-sm font-medium text-[color:var(--muted-foreground)] underline">
        Remove
      </button>
      {state.error ? <p className="text-xs text-rose-600">{state.error}</p> : null}
    </form>
  );
}

/** Staff buttons. A refusal or stop needs a reason, which the advertiser reads. */
export function ReviewAd({ id, title, stage }: { id: string; title: string; stage: "review" | "on" }) {
  const [state, action, pending] = useActionState(reviewAd, {} as AdState);
  return (
    <form onSubmit={submitKeepingValues(action)} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      {/* Enter would press the first button, Approve, while someone types why they reject it. */}
      <input name="note" maxLength={300} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} placeholder={stage === "review" ? "Reason, if you reject it" : "Reason for stopping it"} aria-label={`Reason for ${title}`} className="input-field w-64 py-1.5 text-sm" />
      {stage === "review" ? (
        <button type="submit" name="action" value="approve" disabled={pending} className="btn-primary py-1.5 text-sm">
          Approve
        </button>
      ) : null}
      <button type="submit" name="action" value={stage === "review" ? "reject" : "stop"} disabled={pending} className="btn-secondary py-1.5 text-sm">
        {stage === "review" ? "Reject" : "Stop"}
      </button>
      {state.error ? <p className="text-xs text-rose-600">{state.error}</p> : null}
    </form>
  );
}
