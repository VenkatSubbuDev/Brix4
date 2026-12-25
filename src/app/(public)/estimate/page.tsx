import type { Metadata } from "next";
import Link from "next/link";
import { PortalFooter } from "@/components/portal/portal-footer";
import { ESTIMATE_NONE, ESTIMATE_NOTE, ESTIMATE_TYPES, estimateArgs, estimateBasis, estimateProblem, toEstimate, type EstimateInput } from "@/lib/estimate";
import { formatINR } from "@/lib/format";
import { canonicalCity, citySuggestions } from "@/lib/india-locations";
import { BHK_OPTIONS, filtersToQuery } from "@/lib/portal";
import { portalUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const filled = Object.keys(await searchParams).length > 0;
  return {
    title: "What is my home worth? | Brix4",
    description: "See the price or rent range for your home from similar homes listed on Brix4. Free, no sign-in.",
    alternates: { canonical: portalUrl("/estimate") },
    robots: filled ? { index: false, follow: true } : undefined
  };
}

/** A plain GET form, so it works before any JavaScript loads. */
export default async function EstimatePage({ searchParams }: Props) {
  const params = await searchParams;
  const one = (k: string) => (Array.isArray(params[k]) ? params[k][0] : params[k])?.trim().slice(0, 80) ?? "";
  const bhk = Number(one("bhk"));
  const area = Number(one("area").replace(/,/g, ""));
  const input: EstimateInput = {
    kind: one("kind") === "rent" ? "rent" : "sale",
    type: one("type") || "apartment",
    city: one("city") ? canonicalCity(one("city")) : "",
    locality: one("locality"),
    bhk: Number.isInteger(bhk) && bhk >= 1 && bhk <= 4 ? bhk : null,
    area: area > 0 ? area : null
  };
  const asked = Object.keys(params).length > 0;
  let problem = asked ? estimateProblem(input) : null;
  let estimate = null;
  if (asked && !problem) {
    const { data, error } = await (await createClient()).rpc("portal_price_estimate", estimateArgs(input));
    if (error) problem = "Couldn't work it out just now. Please try again.";
    else estimate = toEstimate(data);
  }
  const unit = input.kind === "rent" ? "/month" : "";

  return (
    <main>
      <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="font-heading text-3xl font-semibold tracking-tight">What is my home worth?</h1>
          <p className="mt-1 text-sm text-[color:var(--muted-foreground)]">A price or rent range from similar homes listed on Brix4.</p>
        </div>

        {problem ? (
          <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">
            {problem}
          </p>
        ) : estimate ? (
          <section className="surface-panel space-y-2" aria-label="Estimate">
            <p className="text-sm text-[color:var(--muted-foreground)]">{input.kind === "rent" ? "Likely rent" : "Likely asking price"}</p>
            <p className="font-heading text-3xl font-semibold">
              {estimate.low === estimate.high ? formatINR(estimate.middle) : `${formatINR(estimate.low)} to ${formatINR(estimate.high)}`}
              {unit}
            </p>
            <p className="text-sm">
              Middle: <strong>{formatINR(estimate.middle)}{unit}</strong>
            </p>
            <p className="text-sm">{estimateBasis(estimate, input)}</p>
            <p className="text-xs text-[color:var(--muted-foreground)]">{ESTIMATE_NOTE}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link href="/post-property" className="btn-primary">
                Post property free
              </Link>
              <Link
                href={`/explore${filtersToQuery({ kind: input.kind, city: input.city, locality: estimate.scope === "locality" ? input.locality : null, type: input.type, bhk: input.kind === "rent" ? input.bhk : null })}`}
                className="btn-secondary"
              >
                See these homes
              </Link>
            </div>
          </section>
        ) : asked ? (
          <p className="surface-panel text-sm">{ESTIMATE_NONE}</p>
        ) : null}

        <form action="/estimate" method="get" className="surface-panel grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">I want to</span>
            <select name="kind" defaultValue={input.kind} className="input-field">
              <option value="sale">Sell</option>
              <option value="rent">Rent it out</option>
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Property type</span>
            <select name="type" defaultValue={input.type} className="input-field">
              {ESTIMATE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">City</span>
            <input name="city" list="estimate-cities" required defaultValue={input.city} className="input-field" />
            <datalist id="estimate-cities">
              {citySuggestions().map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Locality (optional)</span>
            <input name="locality" defaultValue={input.locality} className="input-field" />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Area in sq ft</span>
            <input name="area" inputMode="numeric" defaultValue={input.area ?? ""} className="input-field" />
            <span className="block text-xs text-[color:var(--muted-foreground)]">Needed to sell</span>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">BHK</span>
            <select name="bhk" defaultValue={input.bhk ?? ""} className="input-field">
              <option value="">Not set</option>
              {BHK_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <span className="block text-xs text-[color:var(--muted-foreground)]">Needed to rent it out</span>
          </label>
          <button type="submit" className="btn-primary justify-center sm:col-span-2">
            See the range
          </button>
        </form>
      </div>
      <PortalFooter />
    </main>
  );
}
