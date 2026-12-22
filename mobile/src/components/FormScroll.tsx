import { createContext, forwardRef, useContext, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import {
  Dimensions,
  FlatList,
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
  View,
  type KeyboardEvent,
  type ScrollViewInstance,
  type ScrollViewProps
} from "react-native";

// The app draws edge to edge on Android (Expo SDK 58), so the window no longer shrinks when the keypad opens
// and a field low on the screen ends up behind it. These helpers add room under the content for the keypad
// and scroll the focused field into view. No extra library.

const GAP = 24;

/** Height of the on-screen keyboard (0 when closed). */
export function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (e: KeyboardEvent) =>
      setHeight(e.endCoordinates.height)
    );
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

/** How far a scroll view must move so the focused input sits above the keyboard (0 if it already does). */
function overlap(keyboardTop: number, done: (dy: number) => void) {
  type Measurable = { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void };
  const input = TextInput.State.currentlyFocusedInput?.() as unknown as Measurable | null;
  if (!input?.measureInWindow) return done(0);
  input.measureInWindow((_x, y, _w, h) => done(Math.max(0, y + h + GAP - keyboardTop)));
}

function keyboardTop(e: KeyboardEvent | null, height: number) {
  const win = Dimensions.get("window").height;
  return e?.endCoordinates.screenY ? Math.min(e.endCoordinates.screenY, win - height) : win - height;
}

/** Scrolls the focused field above the keyboard whenever the keyboard opens or the focus moves while it's open. */
function useReveal(scrollBy: (dy: number) => void) {
  const height = useKeyboardHeight();
  const last = useRef<{ e: KeyboardEvent | null; height: number }>({ e: null, height: 0 });
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", (e) => {
      last.current = { e, height: e.endCoordinates.height };
      // Wait one frame so the extra bottom padding is laid out before scrolling.
      requestAnimationFrame(() => overlap(keyboardTop(e, e.endCoordinates.height), (dy) => dy && scrollBy(dy)));
    });
    return () => sub.remove();
  }, [scrollBy]);
  const onFocusChange = () => {
    if (!height) return;
    setTimeout(() => overlap(keyboardTop(last.current.e, height), (dy) => dy && scrollBy(dy)), 50);
  };
  return { height, onFocusChange };
}

const FocusContext = createContext<(() => void) | null>(null);

/** Call from an input's onFocus so moving between fields with the keypad open keeps the new one in view. */
export const useRevealOnFocus = () => useContext(FocusContext);

export type FormScrollHandle = { scrollToEnd: () => void };

/**
 * A ScrollView for forms: content stays reachable above the keypad and the field you tap is scrolled into view.
 * Use it instead of ScrollView (and instead of KeyboardAvoidingView) on every screen with inputs.
 */
export const FormScroll = forwardRef<FormScrollHandle, ScrollViewProps & { children: ReactNode }>(function FormScroll(
  { children, contentContainerStyle, onScroll, ...props },
  handle
) {
  const ref = useRef<ScrollViewInstance>(null);
  const y = useRef(0);
  const scrollBy = useRef((dy: number) => ref.current?.scrollTo({ y: y.current + dy, animated: true })).current;
  const { height, onFocusChange } = useReveal(scrollBy);
  useImperativeHandle(handle, () => ({ scrollToEnd: () => ref.current?.scrollToEnd({ animated: true }) }));
  return (
    <ScrollView
      ref={ref}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
      scrollEventThrottle={32}
      onScroll={(e) => {
        y.current = e.nativeEvent.contentOffset.y;
        onScroll?.(e);
      }}
      contentContainerStyle={[contentContainerStyle, height ? { paddingBottom: height + GAP } : null]}
      {...props}
    >
      <FocusContext.Provider value={onFocusChange}>{children}</FocusContext.Provider>
    </ScrollView>
  );
});

/** Same as FormScroll for a FlatList whose rows have inputs (visit feedback, deal updates). Spread the result onto the list. */
export function useKeyboardAwareList<T>() {
  const ref = useRef<FlatList<T> & { scrollToOffset: (o: { offset: number; animated?: boolean }) => void }>(null);
  const y = useRef(0);
  const scrollBy = useRef((dy: number) => ref.current?.scrollToOffset({ offset: y.current + dy, animated: true })).current;
  const { height, onFocusChange } = useReveal(scrollBy);
  return {
    onFocusChange,
    ref,
    keyboardShouldPersistTaps: "handled" as const,
    scrollEventThrottle: 32,
    onScroll: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
      y.current = e.nativeEvent.contentOffset.y;
    },
    ListFooterComponent: <View style={{ height: height ? height + GAP : 0 }} />
  };
}
