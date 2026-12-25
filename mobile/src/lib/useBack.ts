import { useEffect, useRef, useState } from "react";
import { BackHandler, ToastAndroid } from "react-native";
import { backStep, visitTab } from "./back";

/**
 * Runs `onBack` when Android's back button is pressed; return false to let the next handler decide.
 * The newest handler is asked first, so a panel inside a page closes before the page does.
 * (Modal windows close themselves through onRequestClose.)
 */
export function useBackHandler(onBack: () => boolean, active = true) {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => latest.current());
    return () => sub.remove();
  }, [active]);
}

/** Bottom tabs plus a stack of pages on top, with the back button wired to both. */
export function useNavigation<Tab extends string, Route>(home: Tab) {
  const [tabs, setTabs] = useState<Tab[]>([home]);
  const [stack, setStack] = useState<Route[]>([]);
  const warnedAt = useRef<number | null>(null);

  useBackHandler(() => {
    const now = Date.now();
    const step = backStep({ pages: stack.length, tabs: tabs.length, warnedAt: warnedAt.current, now });
    warnedAt.current = step === "warn" ? now : null;
    if (step === "exit") return false;
    if (step === "page") setStack((s) => s.slice(0, -1));
    else if (step === "tab") setTabs((t) => t.slice(0, -1));
    else ToastAndroid.show("Press back again to exit", ToastAndroid.SHORT);
    return true;
  });

  return {
    tab: tabs[tabs.length - 1],
    setTab: (t: Tab) => setTabs((h) => visitTab(h, t)),
    stack,
    setStack,
    top: stack[stack.length - 1] as Route | undefined,
    push: (r: Route) => setStack((s) => [...s, r]),
    back: () => setStack((s) => s.slice(0, -1))
  };
}
