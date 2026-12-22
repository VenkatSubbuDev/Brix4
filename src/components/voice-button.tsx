"use client";

import { Mic } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// Push-to-talk voice typing with the browser's own speech recognition (Chrome, Edge, Samsung Internet).
// The mic is on only while the button is held or after a tap until the next tap; the red "Listening"
// label shows the whole time. No audio is kept by Brix4 and nothing listens in the background.

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

const getRecognition = (): (new () => Recognition) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const noop = () => () => {};

export function VoiceButton({ onText, label = "Voice typing", className = "" }: { onText: (text: string, final: boolean) => void; label?: string; className?: string }) {
  // Hidden where the browser can't do speech to text (and during server rendering).
  const supported = useSyncExternalStore(noop, () => !!getRecognition(), () => false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const pressedAt = useRef(0);
  const startedNow = useRef(false);
  const cb = useRef(onText);
  useEffect(() => {
    cb.current = onText;
  });
  useEffect(() => () => rec.current?.abort(), []);
  if (!supported) return null;

  function start() {
    const R = getRecognition();
    if (!R) return;
    setError(null);
    const r = new R();
    r.lang = "en-IN";
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      const text = last?.[0]?.transcript?.trim();
      if (text) cb.current(text, last.isFinal);
    };
    r.onend = () => {
      setListening(false);
      rec.current = null;
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed") setError("Allow the microphone for this site to use voice typing.");
      else if (e.error !== "no-speech" && e.error !== "aborted") setError("Couldn't hear that. Try again, or type.");
    };
    rec.current = r;
    r.start();
    setListening(true);
    setTimeout(() => rec.current === r && r.stop(), 60_000); // never longer than a minute
  }

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <button
        type="button"
        aria-label={listening ? "Stop voice typing" : `${label}: hold to talk, or tap`}
        aria-pressed={listening}
        title={listening ? "Stop" : "Hold to talk, or tap"}
        onPointerDown={() => {
          pressedAt.current = Date.now();
          startedNow.current = !listening;
          if (!listening) start();
        }}
        onPointerUp={() => {
          // Held = push-to-talk (letting go stops). A quick tap starts; the next tap stops.
          if (!startedNow.current || Date.now() - pressedAt.current > 450) rec.current?.stop();
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          if (listening) rec.current?.stop();
          else start();
        }}
        className={`icon-btn h-10 w-10 shrink-0 ${listening ? "!border-rose-600 !bg-rose-600 !text-white" : ""}`}
      >
        <Mic className="h-4 w-4" />
      </button>
      {listening ? (
        <span role="status" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
          ● Listening… let go or tap to stop
        </span>
      ) : error ? (
        <span className="text-xs text-rose-600 dark:text-rose-300">{error}</span>
      ) : null}
    </span>
  );
}

/** Mic for a plain GET search form: fills its "q" box and searches when you stop talking. */
export function VoiceSearch() {
  const ref = useRef<HTMLSpanElement>(null);
  return (
    <span ref={ref} className="contents">
      <VoiceButton
        label="Say a place instead of typing"
        onText={(text, final) => {
          const form = ref.current?.closest("form");
          const input = form?.querySelector<HTMLInputElement>('input[name="q"]');
          if (!form || !input) return;
          input.value = text.replace(/[.?!]$/, "");
          if (final) form.requestSubmit();
        }}
      />
    </span>
  );
}
