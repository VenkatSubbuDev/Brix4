import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { DEFAULT_LEAD_FILTER, type LeadFilter } from "../lib/logic";
import { LEAD_SOURCES, LEAD_STATUSES } from "../lib/shared";
import { Button, Chip, ChipRow, Icon, colors, styles } from "./ui";

// "Ready to share" = qualified open leads (score 60+ with budget and locality confirmed).
const STAGES = [{ value: "open", label: "All open" }, { value: "ready", label: "Ready to share" }, ...LEAD_STATUSES, { value: "all", label: "Every lead" }];
export const SORTS: { value: LeadFilter["sort"]; label: string }[] = [
  { value: "follow_up", label: "Next follow-up" },
  { value: "score", label: "Best score" },
  { value: "newest", label: "Newest" }
];

/** Stage, source and order for the leads list. Nothing changes until "Show leads". */
export function LeadFilterSheet({ visible, value, onApply, onClose }: { visible: boolean; value: LeadFilter; onApply: (f: LeadFilter) => void; onClose: () => void }) {
  const [f, setF] = useState(value);
  useEffect(() => {
    if (visible) setF(value);
  }, [visible, value]);
  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(15,23,42,0.35)" }} onPress={onClose} accessibilityLabel="Close" />
        <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: "85%" }}>
          <ScrollView contentContainerStyle={[styles.content, { paddingTop: 18 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontSize: 18, fontWeight: "700", color: colors.foreground }}>Filter leads</Text>
              <Pressable accessibilityLabel="Close" onPress={onClose} hitSlop={12}>
                <Icon name="close" size={22} color={colors.muted} />
              </Pressable>
            </View>
            <Text style={styles.label}>Stage</Text>
            <ChipRow>
              {STAGES.map((s) => (
                <Chip key={s.value} label={s.label} selected={f.status === s.value} onPress={() => setF({ ...f, status: s.value })} />
              ))}
            </ChipRow>
            <Text style={styles.label}>Came from</Text>
            <ChipRow>
              <Chip label="Anywhere" selected={!f.source} onPress={() => setF({ ...f, source: null })} />
              {LEAD_SOURCES.map((s) => (
                <Chip key={s.value} label={s.label} selected={f.source === s.value} onPress={() => setF({ ...f, source: s.value })} />
              ))}
            </ChipRow>
            <Text style={styles.label}>Show first</Text>
            <ChipRow>
              {SORTS.map((s) => (
                <Chip key={s.value} label={s.label} selected={f.sort === s.value} onPress={() => setF({ ...f, sort: s.value })} />
              ))}
            </ChipRow>
          </ScrollView>
          <View style={{ flexDirection: "row", gap: 8, padding: 16, borderTopWidth: 1, borderTopColor: colors.border }}>
            <View style={{ flex: 1 }}>
              <Button title="Clear" variant="secondary" onPress={() => onApply({ ...DEFAULT_LEAD_FILTER, band: value.band })} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Show leads" onPress={() => onApply(f)} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
