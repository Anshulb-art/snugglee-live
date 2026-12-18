import React, { memo } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useFrameClock } from "../components/AvatarFrame";
import { getBuiltinThemeFromUrl, getRoomThemeKey } from "./roomThemes";

// The host's photo is never decorated. The same clock drives all seven lights.
// Deterministic paths keep them along the edges, below portraits and labels.
const drift = [
  [7, 37, 10, 0.01], [78, 28, 8, 0.41], [89, 46, 11, 0.25],
  [23, 48, 5, 0.61], [81, 52, 5, 0.09], [13, 30, 7, 0.32], [64, 34, 4, 0.48],
] as const;
export const RoomAmbience = memo(function RoomAmbience({ themeKey, backgroundUrl }: {
  themeKey?: string;
  backgroundUrl?: string | null;
}) {
  const theme = getRoomThemeKey(themeKey, backgroundUrl);
  const photo = backgroundUrl && !getBuiltinThemeFromUrl(backgroundUrl);
  const lantern = theme === "lantern";
  const active = !photo && (lantern || theme === "skyloft" || theme === "library" || theme === "sakura" || theme === "coast");
  const phase = useFrameClock(active ? 15000 : 0);
  if (!phase) return null;
  const tint = theme === "coast" ? "#AFFFFB" : theme === "sakura" ? "#FFBACA" : "#FFD189";
  return (
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
          testID="room-ambience" style={[StyleSheet.absoluteFill, {overflow:"hidden"}]}>
      {drift.map(([x, y, d, offset], i) => {
        const inputRange = [0, offset, offset + .065, offset + .275, offset + .38, 1];
        const move = (outputRange: number[]) => phase.interpolate({inputRange, outputRange});
        return (
          <Animated.View key={i} style={{
            position:"absolute", left:`${x}%`, top:`${y}%`,
            opacity:move([0,0,.68,.5,0,0]),
            transform:[{translateY:move([0,0,-12,-59,-91,-91])},
              {translateX:move([0,0,-3,8,2,2])},{scale:move([1,1,1,.82,.6,.6])}],
          }}>
            <Svg width={d} height={d * 1.4} viewBox="0 0 16 22">
              {lantern && d >= 8 ? <>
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
