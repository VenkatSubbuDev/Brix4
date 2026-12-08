import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

/**
 * Who the app is for on this phone, picked on the first screen:
 * "buyer" sees the brix4.com property search, "agent" gets the CRM. Saved so the question is asked once.
 */
export type AppMode = "buyer" | "agent";

const MODE_KEY = "brix4-mode";

type ModeState = { ready: boolean; mode: AppMode | null; setMode: (m: AppMode | null) => void };

const ModeContext = createContext<ModeState | null>(null);

export function ModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<AppMode | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(MODE_KEY)
      .then((v) => setModeState(v === "buyer" || v === "agent" ? v : null))
      .finally(() => setReady(true));
  }, []);

  const setMode = useCallback((m: AppMode | null) => {
    setModeState(m);
    if (m) AsyncStorage.setItem(MODE_KEY, m);
    else AsyncStorage.removeItem(MODE_KEY);
  }, []);

  return <ModeContext.Provider value={{ ready, mode, setMode }}>{children}</ModeContext.Provider>;
}

export function useMode() {
  const ctx = useContext(ModeContext);
  if (!ctx) throw new Error("useMode must be used inside ModeProvider");
  return ctx;
}
