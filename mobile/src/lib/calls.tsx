import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Linking } from "react-native";

export type CallTarget = { id: string; full_name: string; phone: string | null };

type CallState = {
  /** Opens the dialer and remembers who was called. */
  startCall: (lead: CallTarget) => void;
  /** The lead to ask "how did the call go?" about, once the user is back in the app. */
  prompt: CallTarget | null;
  dismiss: () => void;
};

const CallContext = createContext<CallState>({ startCall: () => {}, prompt: null, dismiss: () => {} });

/**
 * After a call, brokers forget to note what happened. When the app comes back to the foreground
 * after a call started from Brix4, we ask straight away.
 */
export function CallProvider({ children }: { children: ReactNode }) {
  const pending = useRef<{ lead: CallTarget; at: number } | null>(null);
  const [prompt, setPrompt] = useState<CallTarget | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      const p = pending.current;
      // Ignore quick flickers; a real call takes the app away for a few seconds at least.
      if (state === "active" && p && Date.now() - p.at > 3000 && Date.now() - p.at < 3 * 3600 * 1000) {
        pending.current = null;
        setPrompt(p.lead);
      }
    });
    return () => sub.remove();
  }, []);

  const startCall = useCallback((lead: CallTarget) => {
    if (!lead.phone) return;
    pending.current = { lead, at: Date.now() };
    Linking.openURL(`tel:${lead.phone}`);
  }, []);

  const dismiss = useCallback(() => setPrompt(null), []);

  return <CallContext.Provider value={{ startCall, prompt, dismiss }}>{children}</CallContext.Provider>;
}

export const useCalls = () => useContext(CallContext);
