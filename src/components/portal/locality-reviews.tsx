"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Star } from "lucide-react";
import { submitLocalityReview, type LocalityReviewState } from "@/lib/portal-actions";

function StarInput({ name, label, required }: { name: string; label: string; required?: boolean }) {
  const [value, setValue] = useState(0);
  return (
    <fieldset className="flex items-center justify-between gap-3">
      <legend className="sr-only">{label}</legend>
      <span className="text-sm">{label}</span>
      <span className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer">
            <input type="radio" name={name} value={n} required={required} className="sr-only" onChange={() => setValue(n)} />
            <Star className={`h-5 w-5 ${n <= value ? "fill-amber-400 text-amber-400" : "text-[color:var(--muted-foreground)]"}`} aria-label={`${label}: ${n} of 5`} />
          </label>
        ))}
      </span>
    </fieldset>
  );
}

export function LocalityReviewForm({ city, locality, path }: { city: string; locality: string; path: string }) {
  const [state, action, pending] = useActionState(submitLocalityReview.bind(null, city, locality), {} as LocalityReviewState);
  if (state.ok) return <p className="surface-panel text-sm font-medium text-emerald-700 dark:text-emerald-300">Thanks! Your review is saved.</p>;
  return (
    <form action={action} className="surface-panel space-y-3">
      <h3 className="font-heading text-lg font-semibold">Rate {locality}</h3>
      <StarInput name="rating" label="Overall" required />
      <StarInput name="connectivity" label="Getting around" />
      <StarInput name="safety" label="Safety" />
      <StarInput name="amenities" label="Shops, schools, hospitals" />
      <input name="name" required maxLength={80} placeholder="Your name" aria-label="Your name" className="input-field" />
      <textarea name="comment" rows={3} maxLength={1000} placeholder="What's it like to live here? (optional)" aria-label="Comment" className="input-field" />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="lives_here" /> I live or work here
      </label>
      {state.error ? (
        <p className="text-sm text-rose-600">
          {state.error}{" "}
          {state.signIn ? (
            <Link href={`/account/login?next=${encodeURIComponent(path)}`} className="font-semibold text-[color:var(--brand)]">
              Sign in
            </Link>
          ) : null}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="btn-primary text-sm">
        {pending ? "Saving…" : "Post review"}
      </button>
    </form>
  );
}
