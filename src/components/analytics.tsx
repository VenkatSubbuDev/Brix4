"use client";

import Link from "next/link";
import Script from "next/script";
import { useSyncExternalStore } from "react";

// Google Analytics 4 and Microsoft Clarity on public pages only (landing, explore, agent sites).
// Never inside the dashboard: Clarity records screens, and dashboard screens show buyers' names and phones.
// Nothing loads until the visitor accepts (India's DPDP Act asks for consent). Without the env IDs this renders nothing.

const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
const CLARITY_ID = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID;
const KEY = "brix4-consent";
const EVENT = "brix4-consent-change";

type Choice = "granted" | "denied" | null;

function readChoice(): Choice {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return "denied";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function setChoice(choice: Choice) {
  try {
    if (choice) window.localStorage.setItem(KEY, choice);
    else window.localStorage.removeItem(KEY);
  } catch {
    // Private mode: the banner simply shows again next visit.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function Analytics() {
  // "unknown" on the server, so nothing renders until the browser has read the saved choice.
  const choice = useSyncExternalStore<Choice | "unknown">(subscribe, readChoice, () => "unknown");
  if (!GA_ID && !CLARITY_ID) return null;

  if (choice === "granted") {
    return (
      <>
        {GA_ID ? (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
            <Script id="ga4" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}');`}
            </Script>
          </>
        ) : null}
        {CLARITY_ID ? (
          <Script id="clarity" strategy="afterInteractive">
            {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${CLARITY_ID}");`}
          </Script>
        ) : null}
      </>
    );
  }

  if (choice !== null) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie choices"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-xl border border-[color:var(--border)] bg-[color:var(--card)] p-4 shadow-lg sm:inset-x-6"
    >
      <p className="text-sm">
        We use cookies to see which pages help visitors, so we can improve them. No ads, and we don&apos;t sell your data.{" "}
        <Link href="/privacy" className="font-medium text-[color:var(--brand)]">
          Privacy policy
        </Link>
      </p>
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn-primary py-1.5 text-sm" onClick={() => setChoice("granted")}>
          Accept
        </button>
        <button type="button" className="btn-secondary py-1.5 text-sm" onClick={() => setChoice("denied")}>
          Only necessary
        </button>
      </div>
    </div>
  );
}

/** Footer link that clears the saved choice so the banner shows again. */
export function CookieSettingsButton({ className = "" }: { className?: string }) {
  if (!GA_ID && !CLARITY_ID) return null;
  return (
    <button
      type="button"
      className={`hover:text-[color:var(--foreground)] ${className}`}
      onClick={() => {
        const hadAnalytics = readChoice() === "granted";
        setChoice(null);
        // Scripts already loaded can't be unloaded; a reload starts clean.
        if (hadAnalytics) window.location.reload();
      }}
    >
      Cookie choices
    </button>
  );
}
