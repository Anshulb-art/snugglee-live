import React from "react";
import { View } from "react-native";
import { RoomEntranceBanner } from "./RoomEntranceBanner";

/** A rank without an equipped entrance uses the same crest, with no vehicle. */
export function NobilityArrival({
  tier,
  name,
  durationMs,
  reducedMotion,
}: {
  tier: number;
  name: string;
  durationMs: number;
  reducedMotion: boolean;
}) {
  return (
    <View
      testID="room-nobility-arrival"
      pointerEvents="none"
      style={{ position: "absolute", bottom: 0, left: 10, right: 10, zIndex: 5 }}
    >
      <RoomEntranceBanner tier={tier} name={name} durationMs={durationMs} reducedMotion={reducedMotion} />
    </View>
  );
}
