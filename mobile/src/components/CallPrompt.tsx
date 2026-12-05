import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useCalls } from "../lib/calls";
import { useSession } from "../lib/session";
import { LogForm } from "./LogForm";
import { Icon, colors, styles } from "./ui";

/** Bottom sheet that pops up when the user comes back from a call started in Brix4. */
export function CallPrompt({ onSaved }: { onSaved: () => void }) {
  const { prompt, dismiss } = useCalls();
  const { org } = useSession();
  if (!prompt || !org) return null;

  return (
    <Modal transparent animationType="slide" visible onRequestClose={dismiss}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.35)" }} onPress={dismiss} />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            maxHeight: "80%"
          }}
        >
          <ScrollView contentContainerStyle={[styles.content, { paddingTop: 18 }]} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontSize: 18, fontWeight: "700", color: colors.foreground, flexShrink: 1 }}>
                How did the call with {prompt.full_name.split(" ")[0]} go?
              </Text>
              <Pressable accessibilityLabel="Close" onPress={dismiss} hitSlop={12}>
                <Icon name="close" size={22} color={colors.muted} />
              </Pressable>
            </View>
            <LogForm
              orgId={org.orgId}
              leadId={prompt.id}
              callOnly
              onSaved={() => {
                dismiss();
                onSaved();
              }}
            />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
