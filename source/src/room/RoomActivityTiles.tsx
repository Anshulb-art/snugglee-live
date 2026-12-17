import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Dice, Gamepad2, Gift, Ludo, MessagesSquare, Swords } from "../components/VoiceIcons";

export type ActivityKey = "games" | "pk" | "lucky" | "dice" | "truth" | "ludo";
const activities = [
  { key: "games", label: "Games", Icon: Gamepad2, color: "#DACBFF" },
  { key: "pk", label: "PK", Icon: Swords, color: "#F1B6CD" },
  { key: "lucky", label: "Lucky Draw", Icon: Gift, color: "#EAD3A3" },
  { key: "dice", label: "Dice", Icon: Dice, color: "#A0E9D8" },
  { key: "truth", label: "Truth or Dare", Icon: MessagesSquare, color: "#D6C0EA" },
  { key: "ludo", label: "Ludo", Icon: Ludo, color: "#B8D7FF" },
] as const;

/** Shortcuts only: starting or joining remains an explicit action in the activity panel. */
export function RoomActivityTiles({
  enabled,
  onActivity,
}: {
  enabled: boolean;
  onActivity: (activity: ActivityKey) => void;
}) {
  return (
    <ScrollView
      testID="room-activity-tiles"
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={s.rail}
      style={s.scroll}
    >
      {activities.map((activity) => (
        <Pressable
          key={activity.key}
          accessibilityRole="button"
          accessibilityLabel={`Open ${activity.label}`}
          accessibilityHint={
            enabled
              ? "Choose an activity without starting a game"
              : "Room activities are disabled by the host"
          }
          accessibilityState={{ disabled: !enabled }}
          disabled={!enabled}
          onPress={() => {
            if (enabled) onActivity(activity.key);
          }}
          style={({ pressed }) => [s.tile, { opacity: !enabled ? 0.4 : pressed ? 0.7 : 1 }]}
        >
          <View style={s.chip}>
            <View style={[s.glyph, { borderColor: activity.color + "66", backgroundColor: "#151B37D9" }]}>
              <activity.Icon size={20} color={activity.color} strokeWidth={1.85} accessible={false} />
            </View>
            <Text numberOfLines={1} style={s.label}>
              {activity.key === "lucky" ? "Lucky" : activity.key === "truth" ? "Truth" : activity.label}
            </Text>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 0 },
  rail: { paddingHorizontal: 10, paddingVertical: 5, gap: 5, flexGrow: 1, justifyContent: "space-around" },
  tile: { minWidth: 46, minHeight: 50, justifyContent: "center" },
  chip: { flexDirection: "column", gap: 3, alignItems: "center" },
  glyph: {
    width: 34,
    height: 34,
    borderWidth: 1,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
  },
  label: {
    color: "#FFFDF9",
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    textShadowColor: "#080B1B",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
});
