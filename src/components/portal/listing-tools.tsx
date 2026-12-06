"use client";

import { useActionState, useState } from "react";
import { Flag, Star } from "lucide-react";
import { formatINR } from "@/lib/format";
import { emi, REPORT_REASONS } from "@/lib/portal-format";
import { reportListing, submitReview, type ReportState, type ReviewState } from "@/lib/portal-actions";

/** Home loan EMI for the listing price. */
export function EmiCalculator({ price }: { price: number }) {
  const [down, setDown] = useState(20);
  const [rate, setRate] = useState(8.5);
  const [years, setYears] = useState(20);
  const loan = Math.round(price * (1 - down / 100));
  const monthly = emi(loan, rate, years);

  return (
    <section className="surface-panel space-y-3">
      <h2 className="font-semibold">Home loan EMI</h2>
      <p className="font-heading text-2xl font-semibold">
        ₹{Math.round(monthly).toLocaleString("en-IN")}
        <span className="text-sm font-normal text-[color:var(--muted-foreground)]">/month</span>
      </p>
      <p className="text-xs text-[color:var(--muted-foreground)]">
        Loan {formatINR(loan)} · total interest {formatINR(Math.max(0, monthly * years * 12 - loan))}
      </p>
      <label className="block text-sm">
        <span className="flex justify-between">
          Down payment <b>{down}%</b>
        </span>
        <input type="range" min={10} max={80} step={5} value={down} onChange={(e) => setDown(Number(e.target.value))} className="w-full accent-[color:var(--brand)]" />
      </label>
      <label className="block text-sm">
        <span className="flex justify-between">
          Interest rate <b>{rate.toFixed(2)}%</b>
        </span>
        <input type="range" min={6.5} max={12} step={0.05} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full accent-[color:var(--brand)]" />
      </label>
      <label className="block text-sm">
        <span className="flex justify-between">
          Tenure <b>{years} years</b>
        </span>
        <input type="range" min={5} max={30} step={1} value={years} onChange={(e) => setYears(Number(e.target.value))} className="w-full accent-[color:var(--brand)]" />
      </label>
      <p className="text-xs text-[color:var(--muted-foreground)]">An estimate. Your bank&apos;s rate and charges decide the real EMI.</p>
    </section>
  );
}


export function ReportListing({ propertyId }: { propertyId: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ReportState, FormData>(reportListing.bind(null, propertyId), {});

  if (state.ok) return <p className="text-xs text-[color:var(--muted-foreground)]">Thanks. Our team will check this listing.</p>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-xs text-[color:var(--muted-foreground)] hover:text-rose-600">
        <Flag className="h-3.5 w-3.5" /> Report this listing
      </button>
    );
  }
  return (
    <form action={action} className="surface-panel space-y-2.5">
      <h2 className="text-sm font-semibold">What&apos;s wrong with this listing?</h2>
      <fieldset className="space-y-1.5 text-sm">
        {REPORT_REASONS.map((r) => (
          <label key={r.value} className="flex items-center gap-2">
            <input type="radio" name="reason" value={r.value} required /> {r.label}
          </label>
        ))}
      </fieldset>
      <textarea name="details" rows={2} placeholder="Anything else we should know (optional)" aria-label="Details" className="input-field" />
      <input name="phone" type="tel" placeholder="Your mobile, if we may call you (optional)" aria-label="Your mobile" className="input-field" />
      <input name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {state.error ? <p className="text-sm text-rose-600">{state.error}</p> : null}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="btn-primary text-sm">
          {pending ? "Sending…" : "Send report"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn-secondary text-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Star rating + comment. Only phone numbers that enquired with this agency are accepted (checked in the database). */
export function ReviewForm({ slug, agencyName }: { slug: string; agencyName: string }) {
  const [state, action, pending] = useActionState(submitReview.bind(null, slug), {} as ReviewState);
  const [rating, setRating] = useState(0);
  if (state.ok) return <p className="surface-panel text-sm font-medium text-emerald-700 dark:text-emerald-300">Thanks! Your review is saved.</p>;
  return (
    <form action={action} className="surface-panel space-y-3">
      <h2 className="font-heading text-lg font-semibold">Rate {agencyName}</h2>
      <p className="text-xs text-[color:var(--muted-foreground)]">Only people who enquired with this agent can review. Use the mobile number you gave them.</p>
      <fieldset className="flex gap-1" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer">
            <input type="radio" name="rating" value={n} required className="sr-only" onChange={() => setRating(n)} />
            <Star className={`h-7 w-7 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-[color:var(--muted-foreground)]"}`} aria-label={`${n} star${n === 1 ? "" : "s"}`} />
          </label>
        ))}
      </fieldset>
      <div className="grid gap-2 sm:grid-cols-2">
        <input name="name" required maxLength={80} placeholder="Your name" aria-label="Your name" className="input-field" />
        <input name="phone" type="tel" required placeholder="Your mobile" aria-label="Your mobile" className="input-field" />
      </div>
      <textarea name="comment" rows={3} maxLength={1000} placeholder="How was your experience? (optional)" aria-label="Comment" className="input-field" />
      <input name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {state.error ? <p className="text-sm text-rose-600">{state.error}</p> : null}
      <button type="submit" disabled={pending} className="btn-primary text-sm">
        {pending ? "Saving…" : "Post review"}
      </button>
    </form>
  );
}
