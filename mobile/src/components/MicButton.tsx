import { useRef } from "react";
import { Pressable, Text, View } from "react-native";
import { useVoiceInput } from "../lib/voice";
import { Icon, colors, styles } from "./ui";

/**
 * Hold to talk, or tap to start and tap again to stop. While listening the button turns red and a
 * "Listening" bar shows, so it is always clear the mic is on.
 */
export function MicButton({ onText, size = 44, light }: { onText: (text: string, final: boolean) => void; size?: number; light?: boolean }) {
  const { state, error, start, stop, listening } = useVoiceInput(onText);
  const pressedAt = useRef(0);
  const startedByPress = useRef(false);

  return (
    <View style={{ alignItems: "flex-end", gap: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={listening ? "Stop voice typing" : "Voice typing: hold to talk, or tap"}
        accessibilityState={{ busy: state === "starting", selected: listening }}
        onPressIn={() => {
          pressedAt.current = Date.now();
          startedByPress.current = !listening;
          if (!listening) start();
        }}
        onPressOut={() => {
          const held = Date.now() - pressedAt.current;
          // A long press is push-to-talk: letting go stops. A quick tap starts; the next tap stops.
          if (startedByPress.current ? held > 450 : true) stop();
        }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: listening ? colors.danger : light ? "rgba(255,255,255,0.18)" : colors.surfaceMuted
        }}
      >
        <Icon name={listening ? "mic" : "mic-outline"} size={Math.round(size * 0.48)} color={listening ? "#fff" : light ? "#fff" : colors.brand} />
      </Pressable>
      {listening ? (
        <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(225,29,72,0.1)", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger }} />
          <Text style={{ color: colors.danger, fontWeight: "600", fontSize: 12 }}>Listening… let go or tap to stop</Text>
        </View>
      ) : error ? (
        <Text style={[styles.error, { fontSize: 12, maxWidth: 220, textAlign: "right" }]}>{error}</Text>
      ) : null}
    </View>
  );
}

/** Keeps what was typed before the mic and adds the spoken words after it. */
export function appendSpoken(before: string, spoken: string) {
  const base = before.trimEnd();
  if (!base) return spoken.charAt(0).toUpperCase() + spoken.slice(1);
  return `${base}${/[.!?]$/.test(base) ? " " : ". "}${spoken.charAt(0).toUpperCase()}${spoken.slice(1)}`;
}
