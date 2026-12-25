"use client";

import { useEffect, useState } from "react";
import { BellPlus, Check, GitCompare, Heart } from "lucide-react";
import { recordView } from "@/lib/viewer-actions";
import { MAX_COMPARE, saved, useSaved } from "./saved";

export function ShortlistButton({ id, className = "" }: { id: string; className?: string }) {
  const { shortlist } = useSaved();
  const on = shortlist.includes(id);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        saved.toggleShortlist(id);
      }}
      aria-pressed={on}
      aria-label={on ? "Remove from shortlist" : "Add to shortlist"}
      title={on ? "Shortlisted" : "Shortlist"}
      className={`relative z-10 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-sm hover:bg-white ${className}`}
    >
      <Heart className={`h-4 w-4 ${on ? "fill-rose-500 text-rose-500" : ""}`} />
    </button>
  );
}

export function CompareButton({ id }: { id: string }) {
  const { compare } = useSaved();
  const on = compare.includes(id);
  const [full, setFull] = useState(false);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        setFull(!saved.toggleCompare(id));
      }}
      aria-pressed={on}
      className="relative z-10 inline-flex items-center gap-1 text-xs font-medium text-[color:var(--muted-foreground)] hover:text-[color:var(--foreground)]"
    >
      {on ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <GitCompare className="h-3.5 w-3.5" />}
      {full ? `Compare up to ${MAX_COMPARE}` : on ? "In compare" : "Compare"}
    </button>
  );
}

/** Remembers that this listing was viewed: in this browser, and in the account when signed in. */
export function RecordView({ id, signedIn }: { id: string; signedIn: boolean }) {
  useEffect(() => {
    saved.viewed(id);
    if (signedIn) recordView("property", id).catch(() => {});
  }, [id, signedIn]);
  return null;
}

export function RecordProjectView({ id }: { id: string }) {
  useEffect(() => {
    recordView("project", id).catch(() => {});
  }, [id]);
  return null;
}

export function SaveSearchButton({ query, label }: { query: string; label: string }) {
  const { searches } = useSaved();
  const on = searches.some((s) => s.query === query);
  return (
    <button
      type="button"
      onClick={() => (on ? saved.removeSearch(query) : saved.saveSearch(query, label))}
      className="btn-secondary text-sm"
      aria-pressed={on}
    >
      {on ? <Check className="h-4 w-4 text-emerald-600" /> : <BellPlus className="h-4 w-4" />}
      {on ? "Search saved" : "Save this search"}
    </button>
  );
}

/** Small header link with the shortlist count. */
export function SavedLink() {
  const { shortlist, compare } = useSaved();
  return (
    <span className="inline-flex items-center gap-3">
      <a href="/saved" className="relative inline-flex items-center gap-1 text-sm font-medium" aria-label={`Shortlist, ${shortlist.length} homes`}>
        <Heart className="h-4 w-4" />
        <span className="hidden sm:inline">Saved</span>
        {shortlist.length ? (
          <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-semibold text-white">{shortlist.length}</span>
        ) : null}
      </a>
      {compare.length ? (
        <a href="/compare" className="hidden items-center gap-1 text-sm font-medium sm:inline-flex">
          <GitCompare className="h-4 w-4" /> Compare ({compare.length})
        </a>
      ) : null}
    </span>
  );
}
