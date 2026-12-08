import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import { getMemberships, recordActivity } from "./data";
import { useMode } from "./mode";
import { supabase } from "./supabase";
import type { Membership } from "./types";

const ORG_KEY = "brix4-org";

type SessionState = {
  loading: boolean;
  session: Session | null;
  memberships: Membership[];
  org: Membership | null;
  /** Owners and managers see every lead; telecallers and field agents only their own. */
  canSeeAllLeads: boolean;
  error: string | null;
  switchOrg: (orgId: string) => void;
  reload: () => void;
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [loadingOrgs, setLoadingOrgs] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  // Only the agent app needs an agency (getMemberships creates one on first visit); home seekers never get one.
  const { mode } = useMode();
  const userId = mode === "agent" ? session?.user.id : undefined;
  useEffect(() => {
    if (!userId) {
      setMemberships([]);
      return;
    }
    let cancelled = false;
    setLoadingOrgs(true);
    setError(null);
    // Last-active for the admin panel; never blocks sign-in.
    recordActivity(Platform.OS === "ios" ? "ios" : "android").catch(() => {});
    Promise.all([getMemberships(userId), AsyncStorage.getItem(ORG_KEY)])
      .then(([list, saved]) => {
        if (cancelled) return;
        setMemberships(list);
        setOrgId(list.find((m) => m.orgId === saved)?.orgId ?? list[0]?.orgId ?? null);
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoadingOrgs(false));
    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey]);

  const switchOrg = useCallback((id: string) => {
    setOrgId(id);
    AsyncStorage.setItem(ORG_KEY, id);
  }, []);
  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const org = memberships.find((m) => m.orgId === orgId) ?? null;
  const value: SessionState = {
    loading: !authReady || loadingOrgs,
    session,
    memberships,
    org,
    canSeeAllLeads: org?.role === "owner" || org?.role === "manager",
    error,
    switchOrg,
    reload
  };
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}
