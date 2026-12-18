import React, { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";

export const filmInk = "#080B13";
// Reserved for the King and Queen coronation films.
export function FilmMatte({ horizontal = false }: { horizontal?: boolean }) {
  const id = "fade" + useId().replace(/\W/g, "");
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient
            id={id}
            x1="0%"
            y1="0%"
            x2={horizontal ? "100%" : "0%"}
            y2={horizontal ? "0%" : "100%"}
          >
            <Stop offset="0" stopColor={filmInk} />
            <Stop offset={horizontal ? ".21" : ".14"} stopColor={filmInk} stopOpacity="0" />
            <Stop offset=".8" stopColor={filmInk} stopOpacity="0" />
            <Stop offset="1" stopColor={filmInk} stopOpacity={horizontal ? 0 : 1} />
          </LinearGradient>
          <LinearGradient id={id + "sides"} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0" stopColor={filmInk} />
            <Stop offset=".075" stopColor={filmInk} stopOpacity="0" />
            <Stop offset=".925" stopColor={filmInk} stopOpacity="0" />
            <Stop offset="1" stopColor={filmInk} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={"url(#" + id + ")"} />
        {!horizontal && <Rect width="100%" height="100%" fill={"url(#" + id + "sides)"} />}
      </Svg>
    </View>
  );
}

// Bridge the image edge and the room with a feathered exposure. The opaque
// plateau is sized to the actual camera gate, including compact replay cards.
export function FilmSurround({
  top,
  end,
  accent,
  full,
}: {
  top: number;
  end: number;
  accent: string;
  full: boolean;
}) {
  const key = "stage" + useId().replace(/\W/g, "");

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={key + "bed"} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0" stopColor={filmInk} stopOpacity={full ? 0.38 : 0.5} />
            <Stop offset={Math.min(top, 0.13)} stopColor={filmInk} stopOpacity={full ? 0.97 : 0.88} />
            <Stop offset={top} stopColor={filmInk} />
            <Stop offset={end} stopColor={filmInk} />
            <Stop
              offset={Math.min(1, Math.max(end, 0.82))}
              stopColor={filmInk}
              stopOpacity={full ? 0.98 : 1}
            />
            <Stop offset="1" stopColor={filmInk} stopOpacity={full ? 0.09 : 1} />
          </LinearGradient>
          <RadialGradient id={key + "light"} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={accent} stopOpacity={full ? 0.33 : 0.21} />
            <Stop offset=".54" stopColor={accent} stopOpacity={full ? 0.085 : 0.054} />
            <Stop offset="1" stopColor={accent} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={"url(#" + key + "bed)"} />
        <Ellipse
          cx="50%"
          cy={top * 0.48 * 100 + "%"}
          rx="70%"
          ry={top * 0.52 * 100 + "%"}
          fill={"url(#" + key + "light)"}
        />
        {full && (
          <Ellipse cx="50%" cy="100%" rx="67%" ry={100 * (1 - end) + "%"} fill={"url(#" + key + "light)"} />
        )}
      </Svg>
    </View>
  );
}
