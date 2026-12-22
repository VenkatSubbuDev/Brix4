"use client";

import { useEffect } from "react";

const FIELD = "input:not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]), textarea, select, [contenteditable=true]";

/**
 * Phones: when the on-screen keyboard opens, scroll the field being typed in back into view.
 * The viewport also uses interactive-widget=resizes-content (layout.tsx) and the phone tab bar hides while typing (globals.css).
 */
export function KeyboardFix() {
  useEffect(() => {
    const vv = window.visualViewport;
    let target: HTMLElement | null = null;
    const reveal = () => {
      if (!target || document.activeElement !== target) return;
      const rect = target.getBoundingClientRect();
      const visibleTop = vv?.offsetTop ?? 0;
      const visibleBottom = visibleTop + (vv?.height ?? window.innerHeight);
      if (rect.bottom > visibleBottom - 16 || rect.top < visibleTop + 8) target.scrollIntoView({ block: "center", behavior: "smooth" });
    };
    const onFocus = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el?.matches?.(FIELD) || !window.matchMedia("(pointer: coarse)").matches) return;
      target = el;
      // The keyboard animates in over ~300 ms; check after it settles and again whenever the visible area changes.
      setTimeout(reveal, 350);
    };
    document.addEventListener("focusin", onFocus);
    vv?.addEventListener("resize", reveal);
    return () => {
      document.removeEventListener("focusin", onFocus);
      vv?.removeEventListener("resize", reveal);
    };
  }, []);
  return null;
}
