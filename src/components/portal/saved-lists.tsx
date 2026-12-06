"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BellRing, Clock, Heart, Search, Trash2 } from "lucide-react";
import type { PortalListing } from "@/lib/portal-format";
import { countNewMatches, fetchPortalListings } from "@/lib/portal-actions";
import { ListingCard } from "./listing-card";
import { saved, useSaved } from "./saved";

/** Loads listing cards for ids from the browser's saved lists. */
export function useListings(ids: string[]) {
  const key = ids.join(",");
  const [state, setState] = useState<{ key: string; listings: PortalListing[] } | null>(null);
  useEffect(() => {
    let live = true;
    if (!key) return;
    fetchPortalListings(key.split(",")).then((listings) => live && setState({ key, listings }));
    return () => {
      live = false;
    };
  }, [key]);
  if (!key) return { listings: [] as PortalListing[], loading: false };
  return { listings: state?.key === key ? state.listings : [], loading: state?.key !== key };
}

function Grid({ ids, empty }: { ids: string[]; empty: string }) {
  const { listings, loading } = useListings(ids);
  if (!ids.length) return <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">{empty}</p>;
  if (loading) return <p className="text-sm text-[color:var(--muted-foreground)]">Loading…</p>;
  const gone = ids.length - listings.length;
  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {listings.map((l) => (
          <ListingCard key={l.id} listing={l} />
        ))}
      </ul>
      {gone > 0 ? (
        <p className="text-xs text-[color:var(--muted-foreground)]">
          {gone} saved home{gone === 1 ? " is" : "s are"} no longer available.
        </p>
      ) : null}
    </>
  );
}

function SavedSearchRow({ query, label, seenAt }: { query: string; label: string; seenAt: string }) {
  const [fresh, setFresh] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    countNewMatches(query, seenAt).then((n) => live && setFresh(n));
    return () => {
      live = false;
    };
  }, [query, seenAt]);
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <Link href={`/explore${query}`} onClick={() => saved.markSearchSeen(query)} className="min-w-0 flex-1">
        <p className="truncate font-medium">{label}</p>
        <p className="text-xs text-[color:var(--muted-foreground)]">
          {fresh ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
              <BellRing className="h-3.5 w-3.5" /> {fresh} new since you last looked
            </span>
          ) : fresh === 0 ? (
            "Nothing new since you last looked"
          ) : (
            "Checking for new homes…"
          )}
        </p>
      </Link>
      <button type="button" onClick={() => saved.removeSearch(query)} aria-label={`Delete saved search ${label}`} className="icon-btn">
        <Trash2 className="h-4 w-4" />
      </button>
    </li>
  );
}

export function SavedLists() {
  const { shortlist, recent, searches } = useSaved();
  return (
    <div className="space-y-10">
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 font-heading text-xl font-semibold">
          <Heart className="h-5 w-5 text-rose-500" /> Shortlist ({shortlist.length})
        </h2>
        <Grid ids={shortlist} empty="Tap the heart on any home to keep it here." />
      </section>

      <section className="space-y-4">
        <h2 className="flex items-center gap-2 font-heading text-xl font-semibold">
          <Search className="h-5 w-5 text-[color:var(--brand)]" /> Saved searches
        </h2>
        {searches.length ? (
          <ul className="surface-panel divide-y divide-[color:var(--border)] p-0">
            {searches.map((s) => (
              <SavedSearchRow key={s.query} {...s} />
            ))}
          </ul>
        ) : (
          <p className="surface-panel text-sm text-[color:var(--muted-foreground)]">
            Search for homes and tap “Save this search”. We&apos;ll show you how many new homes match each time you come back.
          </p>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-heading text-xl font-semibold">
            <Clock className="h-5 w-5 text-[color:var(--muted-foreground)]" /> Recently viewed
          </h2>
          {recent.length ? (
            <button type="button" onClick={saved.clearRecent} className="text-xs text-[color:var(--muted-foreground)] hover:underline">
              Clear
            </button>
          ) : null}
        </div>
        <Grid ids={recent.slice(0, 12)} empty="Homes you open will show up here." />
      </section>
    </div>
  );
}
