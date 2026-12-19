import React, { memo } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useFrameClock } from "../components/AvatarFrame";
import { getBuiltinThemeFromUrl, getRoomThemeKey } from "./roomThemes";

// The host's photo is never decorated. The same clock drives every light.
// Deterministic paths keep them along the edges, below portraits and labels.
const drift = [
  [7, 37, 10, 0.01], [78, 28, 8, 0.41], [89, 46, 11, 0.25],
  [23, 48, 5, 0.61], [81, 52, 5, 0.09], [13, 30, 7, 0.32], [64, 34, 4, 0.48],
] as const;
const denseDrift = [...drift, [6, 51, 6, 0.18], [94, 31, 4, 0.56], [29, 33, 5, 0.37]] as const;
export const RoomAmbience = memo(function RoomAmbience({ themeKey, backgroundUrl, dense = false }: {
  dense?: boolean;
  themeKey?: string;
  backgroundUrl?: string | null;
}) {
  const theme = getRoomThemeKey(themeKey, backgroundUrl);
  const photo = backgroundUrl && !getBuiltinThemeFromUrl(backgroundUrl);
  const lantern = theme === "lantern" || theme === "pavilion";
  const studio = theme === "peachfm";
  const race = theme === "slipstream";
  const active = !photo && (lantern || studio || race || theme === "skyloft" || theme === "library" || theme === "sakura" || theme === "coast");
  const phase = useFrameClock(active ? 15000 : 0);
  if (!phase) return null;
  const tint = theme === "coast" ? "#AFFFFB" : theme === "sakura" ? "#FFBACA" : "#FFD189";
  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
          testID="room-ambience" style={[StyleSheet.absoluteFill, {overflow:"hidden"}]}>
      {(dense ? denseDrift : drift).map(([x, y, d, offset], i) => {
        const inputRange = [0, offset, offset + .065, offset + .275, offset + .38, 1];
        const move = (outputRange: number[]) => phase.interpolate({inputRange, outputRange});
        return (
          <Animated.View key={i} style={{
            position:"absolute", left:`${x}%`, top:`${y}%`,
            opacity:move([0,0,.68,.5,0,0]),
            transform: race
              ? [{ translateX: move([0, 0, -4, -26, -48, -48]) }, { translateY: move([0, 0, 2, 8, 15, 15]) }]
              : [{translateY:move([0,0,-12,-59,-91,-91])},
                 {translateX:move([0,0,-3,8,2,2])},{scale:move([1,1,1,.82,.6,.6])}],
          }}>
            <Svg width={d} height={d * 1.4} viewBox="0 0 16 22">
              {studio ? (
                <Path d="M7 3L15 1V6L10 7V16A5 4 0 1 1 7 12Z" fill={i % 2 ? "#ED5D2F" : "#135449"} />
              ) : race ? (
                <Path d="M0 13L16 7L4 14Z" fill={i % 2 ? "#C4FC4B" : "#9FCDFF"} />
              ) : lantern && d >= 8 ? <>
                <Path d="M1 4 Q8 -1 15 4 L12 18 L4 18Z" fill="#FF8647" />
                <Path d="M4 3 Q7 1 11 3L10 17H6Z" fill="#FFCF70" />
                <Path d="M4 18 Q8 10 12 18 Q8 20 4 18Z" fill="#FFF9D1"/>
              </> : <Path d="M8 1Q9 10 16 11Q9 12 8 21Q7 12 0 11Q7 10 8 1" fill={tint}/>}
            </Svg>
          </Animated.View>
        );
      })}
    </View>
  );
});
