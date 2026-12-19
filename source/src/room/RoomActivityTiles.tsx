import { useRoomTone } from "./RoomTone";
import React from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ChevronRight, Dice, Gamepad2, Image as Scene, Gift, Ludo, MessagesSquare, Swords } from "../components/VoiceIcons";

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
  onScene,
}: {
  enabled: boolean;
  foldable?: boolean;
  onActivity: (activity: ActivityKey) => void;
  onScene?: () => void;
}) {
  const tone = useRoomTone();
  const [expanded, setExpanded] = React.useState(false);
  if (foldable && !expanded) {
    const radio = tone.key === "peachfm";
    const race = tone.key === "slipstream";
    const jade = tone.key === "pavilion";
    const icon = radio ? require("../../assets/room-controls/peachfm-games.png")
      : race ? require("../../assets/room-controls/slipstream-games.png")
      : jade ? require("../../assets/room-controls/pavilion-games.png") : null;
    const edge = radio ? "#874628" : race ? "#729DE6" : jade ? "#EBC989" : tone.edge;
    const ink = radio ? "#442417" : jade ? "#FFF0C9" : tone.text;
    const block = {
      backgroundColor: radio ? "#FFF2D6" : race ? "#0B1C49F0" : tone.base + "E3",
      borderColor: edge, borderWidth: 1, borderRadius: race ? 6 : radio ? 14 : 24,
      borderBottomWidth: radio ? 3 : 1,
    };
    return (
      <View style={s.shortcuts} pointerEvents="box-none">
        <View style={[s.actionGroup, block]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Play games together"
            accessibilityHint="Open the games list"
            accessibilityState={{ disabled: !enabled }}
            disabled={!enabled}
            onPress={() => { if (enabled) onActivity("games"); }}
            style={({ pressed }) => ({
              minWidth: 44, minHeight: 44, flexShrink: 1, paddingLeft: 9, paddingRight: 6,
              flexDirection: "row", alignItems: "center", gap: 6, opacity: !enabled ? 0.4 : pressed ? 0.68 : 1,
            })}
          >
            {icon ? <Image source={icon} accessible={false} style={{width: 34, height: 34}} resizeMode="contain" />
              : <Gamepad2 size={24} color={tone.light} accent={tone.accent} />}
            <Text numberOfLines={1} maxFontSizeMultiplier={1.6} style={{
              color: ink, fontWeight: race ? "900" : "700", fontSize: 15, flexShrink: 1,
              fontStyle: race ? "italic" : "normal",
            }}>{race ? "GAMES" : "Games"}</Text>
          </Pressable>
          <View style={{ width: 1, height: 18, backgroundColor: edge, opacity: 0.55 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: false }}
            accessibilityLabel="Show room activities"
            onPress={() => setExpanded(true)}
            style={({ pressed }) => [s.option, { opacity: pressed ? 0.65 : 1 }]}
          >
            <ChevronRight size={20} color={race ? tone.accent : ink} />
          </Pressable>
        </View>
        {onScene ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change room background"
            onPress={onScene}
            style={({ pressed }) => [s.option, block, { opacity: pressed ? 0.65 : 1 }]}
          >
            <Scene size={23} color={ink} accent={radio ? "#BC5529" : tone.accent} />
          </Pressable>
        ) : null}
      </View>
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
  shortcuts: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10,
    marginHorizontal: 13, marginVertical: 4, flexShrink: 0,
  },
  actionGroup: { flexDirection: "row", alignItems: "center", flexShrink: 1 },
  option: { minWidth: 44, minHeight: 44, justifyContent: "center", alignItems: "center" },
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
