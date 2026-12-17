import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Dice, Gamepad2, Gift, Ludo, MessagesSquare, Swords } from "../components/VoiceIcons";

export type ActivityKey = "games" | "pk" | "lucky" | "dice" | "truth" | "ludo";
const activities = [
  { key: "games", label: "Games", Icon: Gamepad2, color: "#DACBFF", surface: "#C5A8FF14" },
  { key: "pk", label: "PK", Icon: Swords, color: "#F1B6CD", surface: "#F0A5C514" },
  { key: "lucky", label: "Lucky Draw", Icon: Gift, color: "#EAD3A3", surface: "#E8CC9714" },
  { key: "dice", label: "Dice", Icon: Dice, color: "#A0E9D8", surface: "#81E1BE14" },
  { key: "truth", label: "Truth or Dare", Icon: MessagesSquare, color: "#D6C0EA", surface: "#C5A8E714" },
  { key: "ludo", label: "Ludo", Icon: Ludo, color: "#B8D7FF", surface: "#90BBFF14" },
] as const;

/** Shortcuts only: starting or joining remains an explicit action in the activity panel. */
export function RoomActivityTiles({ enabled, onActivity }: {
  enabled: boolean;
  onActivity: (activity: ActivityKey) => void;
}) {
  return <ScrollView testID="room-activity-tiles" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail} style={s.scroll}>
    {activities.map(activity => <Pressable
      key={activity.key}
      accessibilityRole="button"
      accessibilityLabel={`Open ${activity.label}`}
      accessibilityHint={enabled ? "Choose an activity without starting a game" : "Room activities are disabled by the host"}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={() => { if (enabled) onActivity(activity.key); }}
      style={({ pressed }) => [s.tile, { opacity: !enabled ? 0.4 : pressed ? 0.7 : 1 }]}
    >
      <View style={[s.square, { backgroundColor: activity.surface }]}>
        <activity.Icon size={26} color={activity.color} strokeWidth={1.8} accessible={false} />
      </View>
      <Text numberOfLines={2} style={s.label}>{activity.label}</Text>
    </Pressable>)}
  </ScrollView>;
}

const s = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 0 },
  rail: { paddingHorizontal: 8, paddingTop: 3, paddingBottom: 2, gap: 2, flexGrow: 1, justifyContent: "space-around" },
  tile: { width: 60, minHeight: 80, alignItems: "center", gap: 5 },
  square: { width: 48, height: 48, borderRadius: 14, borderWidth: 1, borderColor: "#E6D9F422", backgroundColor: "#FFFFFF0A", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  label: { color: "#E7DEEF", fontSize: 10, lineHeight: 13, fontWeight: "500", textAlign: "center", minHeight: 26, paddingHorizontal: 1 },
});
