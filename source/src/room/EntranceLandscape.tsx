import React, { memo } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { BackLight, Atmosphere } from "./StageLighting";
import { entranceStage } from "./entranceStages";

type Props = {
  variant: string;
  sku?: string;
  phase: Animated.Value | null;
  width: number;
  height?: number;
  children: React.ReactNode;
};

// One transparent layer for all non-royal arrivals, including the alpha films.
// Keep children mounted across the loading/playback transition so the player
// is never restarted by a resize or by its own onStart callback.
export const EntranceLandscape = memo(function EntranceLandscape({
  variant,
  sku,
  phase,
  width,
  height = width / 1.75,
  children,
}: Props) {
  const stage = entranceStage(variant, sku);
  const props = stage && phase ? { variant, stage, phase, width, height } : null;
  return (
    <View
      testID="entrance-overlay"
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}
    >
      {props && <BackLight {...props} />}
      {children}
      {props && <Atmosphere {...props} />}
    </View>
  );
});
