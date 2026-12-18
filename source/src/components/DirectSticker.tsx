import React from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import { PipSticker, PIP_MOODS, type PipMood } from "./PipSticker";
import { Send, X } from "./VoiceIcons";

export function StickerSheet({
  selected, to, onSelect, onClose, onSend, sending, issue,
}: {
  selected: PipMood;
  to: string;
  onSelect: (id: PipMood) => void;
  onClose: () => void;
  onSend: () => void;
  sending: boolean;
  issue: string;
}) {
  const { colors } = useAppTheme();
  const s = useThemeStyles(styles);
  const insets = useSafeAreaInsets();
  const label = PIP_MOODS.find(m => m.id === selected)?.label;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Dismiss stickers" style={s.shade} onPress={onClose} />
      <View pointerEvents="box-none" style={{ flex: 1, paddingTop: insets.top + 10, justifyContent: "flex-end" }}>
        <View style={[s.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <View style={s.row}>
            <View style={s.title}>
              <Text style={s.heading}>Pip stickers</Text>
              <Text style={s.sub} numberOfLines={1}>To {to}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close stickers" style={s.close} onPress={onClose}>
              <X color={colors.text} size={22} />
            </Pressable>
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={s.grid}>
            <View style={s.preview}>
              <PipSticker key={selected} size={128} mood={selected} animate />
            </View>
            {PIP_MOODS.map(({ id, label: title }) => (
              <Pressable key={id} accessibilityRole="button" accessibilityLabel={"Preview " + title}
                accessibilityState={{ selected: selected === id }} disabled={sending} onPress={() => onSelect(id)}
                style={({ pressed }) => [s.tile, selected === id && s.chosen, pressed && s.pressed]}>
                <PipSticker mood={id} size={50} animate={false} />
                <Text numberOfLines={1} adjustsFontSizeToFit style={s.caption}>{title}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {issue ? <Text style={s.sub} accessibilityRole="alert">{issue}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={"Send " + label + " sticker"}
            disabled={sending} style={({ pressed }) => [s.send, pressed && s.pressed]} onPress={onSend}>
            {sending ? <ActivityIndicator color="#351921" /> : <Send size={20} color="#351921" />}
            <Text style={s.sendLabel}>{sending ? "Sending…" : "Send " + label}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = ({ colors }: AppPalette) => StyleSheet.create({
  shade: { ...StyleSheet.absoluteFill, backgroundColor: "#100521A6" },
  sheet: { flexShrink: 1, alignSelf: "center", width: "100%", maxWidth: 520, gap: 12, padding: 16,
    backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center",
    borderRadius: 22, backgroundColor: colors.raised },
  title: { flex: 1, minWidth: 0 },
  heading: { color: colors.text, fontSize: 20, fontWeight: "700" },
  sub: { color: colors.muted, fontSize: 14, marginTop: 2 },
  preview: { width: "100%", alignItems: "center", borderRadius: 24, backgroundColor: colors.tint, padding: 8 },
  grid: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", rowGap: 8 },
  tile: { width: "23.5%", borderRadius: 18, borderWidth: 1.5, borderColor: "transparent", backgroundColor: colors.raised,
    alignItems: "center", paddingVertical: 6 },
  chosen: { borderColor: colors.accent, backgroundColor: colors.tint },
  caption: { maxWidth: "100%", fontSize: 12, color: colors.text, fontWeight: "600", paddingHorizontal: 2 },
  send: { flexDirection: "row", gap: 8, minHeight: 50, alignItems: "center", justifyContent: "center",
    borderRadius: 25, backgroundColor: "#FF9278", paddingHorizontal: 12 },
  sendLabel: { fontSize: 16, color: "#351921", fontWeight: "700", flexShrink: 1 },
  pressed: { opacity: .8 },
});
