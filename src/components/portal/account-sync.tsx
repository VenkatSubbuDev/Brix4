"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import { pushSaved, syncSaved } from "@/lib/account-actions";
import { createClient } from "@/lib/supabase/client";
import { saved, setAccountHandler, type Store } from "./saved";

/**
 * Header link (Sign in / My account) for brix4.com. When a buyer is signed in it also merges this browser's
 * shortlist and saved searches with their account, then sends every later change to the account.
 */
export function AccountLink() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    let supabase: ReturnType<typeof createClient>;
    try {
      supabase = createClient();
    } catch {
      return; // Supabase not configured (local builds without env)
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let syncedFor: string | null = null;

    const start = async (userId: string | null) => {
      setSignedIn(!!userId);
      if (!userId) {
        syncedFor = null;
        setAccountHandler(null);
        return;
      }
      if (syncedFor === userId) return;
      syncedFor = userId;
      const merged = await syncSaved({ shortlist: saved.current().shortlist, searches: saved.current().searches });
      if (merged) saved.fromAccount(merged.shortlist, merged.searches);
      setAccountHandler((s: Store) => {
        clearTimeout(timer);
        timer = setTimeout(() => void pushSaved({ shortlist: s.shortlist, searches: s.searches }), 600);
      });
    };

    supabase.auth.getSession().then(({ data }) => start(data.session?.user.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      void start(session?.user.id ?? null);
    });
    return () => {
      data.subscription.unsubscribe();
      clearTimeout(timer);
      setAccountHandler(null);
    };
  }, []);

  if (signedIn === null) return <span className="hidden w-[84px] sm:block" aria-hidden />;
  return (
    <Link
      href={signedIn ? "/account" : "/account/login"}
      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-[color:var(--surface-muted)]"
    >
      <UserRound className="h-4 w-4" />
      <span className="hidden sm:inline">{signedIn ? "My account" : "Sign in"}</span>
    </Link>
  );
}
