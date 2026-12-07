"use client";

import { useSyncExternalStore } from "react";

// Shortlist, compare list, recently viewed and saved searches, kept in the visitor's browser.
// No account needed. When a buyer signs in, AccountSync copies the shortlist and saved searches to their account
// and keeps them in step from then on.

export type SavedSearch = { query: string; label: string; savedAt: string; seenAt: string };
export type Store = { shortlist: string[]; compare: string[]; recent: string[]; searches: SavedSearch[] };

const KEY = "brix4-portal";
const EMPTY: Store = { shortlist: [], compare: [], recent: [], searches: [] };
const listeners = new Set<() => void>();
let cache: Store | null = null;

function read(): Store {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Store> | null;
    cache = { ...EMPTY, ...(raw ?? {}) };
  } catch {
    cache = EMPTY;
  }
  return cache;
}

let onAccountChange: ((s: Store) => void) | null = null;

/** Called with the new state whenever the shortlist or saved searches change (signed-in buyers only). */
export function setAccountHandler(fn: ((s: Store) => void) | null) {
  onAccountChange = fn;
}

function write(next: Store, fromAccount = false) {
  const prev = cache ?? EMPTY;
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode or full storage: keep it for this visit only.
  }
  listeners.forEach((l) => l());
  if (!fromAccount && onAccountChange && (prev.shortlist !== next.shortlist || prev.searches !== next.searches)) onAccountChange(next);
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function useSaved() {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

const toggle = (list: string[], id: string, max: number) => (list.includes(id) ? list.filter((x) => x !== id) : [id, ...list].slice(0, max));

export const MAX_COMPARE = 4;

export const saved = {
  /** The current state, read outside React. */
  current: () => read(),
  /** Replace shortlist and saved searches with the account's copy (no echo back to the account). */
  fromAccount: (shortlist: string[], searches: SavedSearch[]) => write({ ...read(), shortlist, searches }, true),
  toggleShortlist: (id: string) => write({ ...read(), shortlist: toggle(read().shortlist, id, 100) }),
  toggleCompare: (id: string) => {
    const s = read();
    if (!s.compare.includes(id) && s.compare.length >= MAX_COMPARE) return false;
    write({ ...s, compare: toggle(s.compare, id, MAX_COMPARE) });
    return true;
  },
  clearCompare: () => write({ ...read(), compare: [] }),
  viewed: (id: string) => {
    const s = read();
    if (s.recent[0] === id) return;
    write({ ...s, recent: [id, ...s.recent.filter((x) => x !== id)].slice(0, 20) });
  },
  clearRecent: () => write({ ...read(), recent: [] }),
  saveSearch: (query: string, label: string) => {
    const s = read();
    const now = new Date().toISOString();
    write({ ...s, searches: [{ query, label, savedAt: now, seenAt: now }, ...s.searches.filter((x) => x.query !== query)].slice(0, 10) });
  },
  removeSearch: (query: string) => write({ ...read(), searches: read().searches.filter((x) => x.query !== query) }),
  markSearchSeen: (query: string) =>
    write({ ...read(), searches: read().searches.map((x) => (x.query === query ? { ...x, seenAt: new Date().toISOString() } : x)) })
};
