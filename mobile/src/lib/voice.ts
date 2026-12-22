// Push-to-talk speech to text. The microphone is used ONLY while the user is holding or has tapped the mic
// button and the "Listening" banner is showing. Nothing runs in the background, no audio is saved or
// uploaded by Brix4, and what is said is never used for ads or profiling. The phone's own speech service
// (Google on most Android phones) turns the speech into text, as with the keyboard's mic.
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from "expo-speech-recognition";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Linking } from "react-native";

const MAX_MS = 60_000;

export type VoiceState = "idle" | "starting" | "listening";

/** Explains the mic before Android's permission prompt (Google Play's prominent disclosure). */
async function ensureMic(): Promise<boolean> {
  const current = await ExpoSpeechRecognitionModule.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) {
    Alert.alert("Microphone is off", "Turn on the microphone for Brix4 in your phone's settings to use voice typing.", [
      { text: "Cancel", style: "cancel" },
      { text: "Open settings", onPress: () => Linking.openSettings() }
    ]);
    return false;
  }
  const ok = await new Promise<boolean>((resolve) =>
    Alert.alert(
      "Speak instead of typing",
      "Brix4 listens only while you hold or tap the mic and the red Listening bar shows. It stops when you let go or tap again. Your words become text; no recording is kept, nothing is heard in the background, and it's never used for ads.",
      [
        { text: "Not now", style: "cancel", onPress: () => resolve(false) },
        { text: "Continue", onPress: () => resolve(true) }
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    )
  );
  if (!ok) return false;
  return (await ExpoSpeechRecognitionModule.requestPermissionsAsync()).granted;
}

/**
 * Voice typing for one field. `start()` on press, `stop()` on release (or a second tap).
 * `onText` gets the live words while speaking, then the final text.
 */
export function useVoiceInput(onText: (text: string, final: boolean) => void) {
  const [state, setState] = useState<VoiceState>("idle");
  const [error, setError] = useState<string | null>(null);
  const active = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cb = useRef(onText);
  useEffect(() => {
    cb.current = onText;
  });

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  useSpeechRecognitionEvent("start", () => active.current && setState("listening"));
  useSpeechRecognitionEvent("end", () => {
    active.current = false;
    clear();
    setState("idle");
  });
  useSpeechRecognitionEvent("result", (e) => {
    if (!active.current && !e.isFinal) return;
    const text = e.results[0]?.transcript?.trim();
    if (text) cb.current(text, e.isFinal);
  });
  useSpeechRecognitionEvent("error", (e) => {
    active.current = false;
    clear();
    setState("idle");
    if (e.error === "no-speech" || e.error === "speech-timeout" || e.error === "aborted") return;
    setError(e.error === "network" ? "Voice typing needs an internet connection." : "Couldn't hear that. Try again, or type instead.");
  });

  const stop = useCallback(() => {
    clear();
    if (active.current) ExpoSpeechRecognitionModule.stop();
  }, []);

  const start = useCallback(async () => {
    if (active.current) return;
    setError(null);
    if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
      setError("Voice typing isn't available on this phone. Install or update the Google app to use it.");
      return;
    }
    setState("starting");
    if (!(await ensureMic())) {
      setState("idle");
      return;
    }
    active.current = true;
    ExpoSpeechRecognitionModule.start({
      lang: "en-IN",
      interimResults: true,
      continuous: false,
      addsPunctuation: true,
      maxAlternatives: 1
      // recordingOptions is left out on purpose: no audio file is ever written.
    });
    timer.current = setTimeout(stop, MAX_MS); // never listen for more than a minute
  }, [stop]);

  // Leaving the screen always ends listening.
  useEffect(
    () => () => {
      clear();
      if (active.current) ExpoSpeechRecognitionModule.abort();
    },
    []
  );

  return { state, error, start, stop, listening: state !== "idle" };
}
