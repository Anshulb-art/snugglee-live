import { useRoomTone } from "./RoomTone";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ChevronRight, Dice, Gamepad2, Gift, Ludo, MessagesSquare, Swords } from "../components/VoiceIcons";

export type ActivityKey = "games" | "pk" | "lucky" | "dice" | "truth" | "ludo";
const activities = [
  { key: "games", label: "Games", Icon: Gamepad2 },
  { key: "pk", label: "PK", Icon: Swords },
  { key: "lucky", label: "Lucky Draw", Icon: Gift },
  { key: "dice", label: "Dice", Icon: Dice },
  { key: "truth", label: "Truth or Dare", Icon: MessagesSquare },
  { key: "ludo", label: "Ludo", Icon: Ludo },
] as const;

/** Shortcuts only: starting or joining remains an explicit action in the activity panel. */
export function RoomActivityTiles({
  enabled,
  foldable = false,
  onActivity,
}: {
  enabled: boolean;
  foldable?: boolean;
  onActivity: (activity: ActivityKey) => void;
}) {
  const tone = useRoomTone();
  const [expanded, setExpanded] = React.useState(false);
  if (foldable && !expanded) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: false }}
        accessibilityLabel="Show room activities"
        onPress={() => setExpanded(true)}
        style={({ pressed }) => [
          s.folded,
          { backgroundColor: tone.base + "D6", borderColor: tone.edge, opacity: pressed ? 0.76 : 1 },
        ]}
      >
        <View style={[s.token, { backgroundColor: tone.lift, borderColor: tone.panel }]}>
          <Gamepad2 size={20} color={tone.light} accent={tone.accent} />
        </View>
        <View style={[s.token, { marginLeft: -12, borderColor: tone.base, backgroundColor: tone.accent }]}>
          <Dice size={17} color={tone.onAccent} />
        </View>
        <Text style={{ color: tone.text, fontWeight: "700", fontSize: 13 }}>Activities</Text>
        <ChevronRight size={17} color={tone.accent} />
      </Pressable>
    );
  }
  return (
    <ScrollView
      testID="room-activity-tiles"
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={s.rail}
      style={[s.scroll, { backgroundColor: tone.base + "A8", borderColor: tone.edge }]}
    >
      {foldable && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: true }}
          accessibilityLabel="Hide room activities"
          onPress={() => setExpanded(false)}
          style={[s.tile, { alignItems: "center", transform: [{ rotate: "180deg" }] }]}
        >
          <ChevronRight size={20} color={tone.accent} />
        </Pressable>
      )}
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
            <View style={[s.glyph, { borderColor: tone.edge, backgroundColor: tone.panel + "88" }]}>
              <activity.Icon
                size={20}
                color={tone.light}
                accent={tone.accent}
                strokeWidth={1.85}
                accessible={false}
              />
            </View>
            <Text numberOfLines={1} style={[s.label, { color: tone.text }]}>
              {activity.key === "lucky" ? "Lucky" : activity.key === "truth" ? "Truth" : activity.label}
            </Text>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  folded: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 1,
    marginLeft: 12,
    marginVertical: 6,
    paddingHorizontal: 9,
    gap: 6,
  },
  token: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 0,
    marginHorizontal: 12,
    borderWidth: 1,
    marginVertical: 5,
    borderRadius: 20,
  },
  rail: { paddingHorizontal: 4, paddingVertical: 5, gap: 1, flexGrow: 1, justifyContent: "space-around" },
  tile: { minWidth: 44, minHeight: 50, justifyContent: "center" },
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
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
  },
});
