import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Icon, SearchBox, colors, styles } from "./ui";

/** A dropdown for long lists: opens a page with a search box. With `allowOther`, what was typed can be used as it is. */
export function SelectField({
  label,
  value,
  placeholder,
  options,
  onChange,
  disabled,
  allowOther
}: {
  label: string;
  value: string;
  placeholder: string;
  options: string[];
  onChange: (value: string) => void;
  disabled?: boolean;
  allowOther?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const typed = q.trim();
  const shown = useMemo(() => {
    const low = typed.toLowerCase();
    if (!low) return options;
    const starts = options.filter((o) => o.toLowerCase().startsWith(low));
    return [...starts, ...options.filter((o) => !starts.includes(o) && o.toLowerCase().includes(low))];
  }, [options, typed]);

  function pick(v: string) {
    onChange(v);
    setOpen(false);
    setQ("");
  }

  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || placeholder}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[styles.input, { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 12 }, disabled && { opacity: 0.5 }]}
      >
        <Text style={{ fontSize: 15, color: value ? colors.foreground : colors.muted, flex: 1 }} numberOfLines={1}>
          {value || placeholder}
        </Text>
        <Icon name="chevron-down" color={colors.muted} />
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={[styles.screen, { flex: 1 }]}>
          <View style={{ padding: 16, gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={styles.h1}>{label}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={() => setOpen(false)}>
                <Icon name="close" size={24} />
              </Pressable>
            </View>
            <SearchBox placeholder={allowOther ? "Search, or type yours" : "Search"} value={q} onChangeText={setQ} autoCorrect={false} />
            {allowOther && typed && !options.some((o) => o.toLowerCase() === typed.toLowerCase()) ? <Button title={`Use "${typed}"`} variant="secondary" onPress={() => pick(typed)} /> : null}
          </View>
          <FlatList
            data={shown}
            keyExtractor={(o) => o}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={20}
            renderItem={({ item }) => (
              <Pressable accessibilityRole="button" accessibilityState={{ selected: item === value }} onPress={() => pick(item)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}>
                <Text style={[styles.rowTitle, { flex: 1 }]}>{item}</Text>
                {item === value ? <Icon name="checkmark" color={colors.brand} /> : null}
              </Pressable>
            )}
            ListEmptyComponent={<Text style={[styles.muted, { padding: 16 }]}>Nothing matches{allowOther ? ". Use what you typed." : "."}</Text>}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}
