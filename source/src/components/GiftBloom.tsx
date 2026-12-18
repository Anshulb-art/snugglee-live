import React, { useId } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";
import { GiftArtwork, GIFT_COLORS, type GiftArtKind } from "./GiftArtwork";

type BloomProps = {
  art: GiftArtKind | "unknown";
  quantity: number;
  size: number;
  progress: Animated.Value;
  travel: number;
  reduced: boolean;
};

// The two outer petals peel off the bud to reveal the tray's gemstone rose.
// Each layer is a native transform. The SVG paths never change on the JS thread.
function Petal({ size }: { size: number }) {
  const gradient = useId().replace(/[^a-zA-Z0-9]/g, "") + "ruby";
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id={gradient} x1="0%" y1="0%" x2="95%" y2="95%">
          <Stop offset="0" stopColor="#FFC2AF" />
          <Stop offset=".24" stopColor="#FA4C66" />
          <Stop offset=".63" stopColor="#BF112F" />
          <Stop offset="1" stopColor="#65051C" />
        </LinearGradient>
      </Defs>
      <Path
        d="M56 65C38 64 23 55 25 36Q26 26 34 22Q35 31 49 37C64 44 66 54 56 65Z"
        fill={`url(#${gradient})`} stroke="#FFB8AF" strokeWidth=".65"
      />
      <Path d="M30 33C30 43 32 53 50 61Q33 49 36 42Z" fill="#FD5B66"/>
      <Path d="M34 24Q35 31 49 37Q37 33 33 27Z" fill="#FFE3C0"/>
    </Svg>
  );
}

function Silk({ size }: { size: number }) {
  const gradient = useId().replace(/[^a-zA-Z0-9]/g, "") + "satin";
  const satin = `url(#${gradient})`;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id={gradient} x1="0%" y1="0%" x2="95%" y2="10%">
          <Stop offset="0" stopColor="#AD492C" />
          <Stop offset=".2" stopColor="#FFF1BF" />
          <Stop offset=".43" stopColor="#DC8C42" />
          <Stop offset=".58" stopColor="#AC4022" />
          <Stop offset=".82" stopColor="#FFE294" />
          <Stop offset="1" stopColor="#D47C45" />
        </LinearGradient>
      </Defs>
      <Path d="M49 73Q20 51 24 72Q30 84 49 75Q69 86 76 72Q77 54 49 73Z"
        fill={satin} stroke="#FFE195" strokeWidth=".8" />
      <Path d="M45 73Q26 65 29 73Q32 78 45 73M54 73Q73 65 71 73Q68 78 54 73" fill="#7B302A" />
      <Path d="M48 73Q42 83 28 87L37 89L38 94Q46 89 51 75Q51 88 64 94L63 88L72 88Q59 82 54 72Z"
        fill={satin} stroke="#EDAF60" strokeWidth=".7" />
      <Path d="M45 70Q50 68 55 70L54 77Q50 79 46 77Z" fill={satin} stroke="#FFF1C8" strokeWidth=".75" />
    </Svg>
  );
}

// Offset, height, reveal time, and final size in the bloom's local coordinate space.
const glints = [
  [-.33, -.29, .23, .13], [.24, -.36, .28, .17],
  [.36, .08, .35, .1], [-.28, .17, .39, .09],
] as const;

export function GiftBloom({ art, quantity, size, travel, reduced, progress }: BloomProps) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "") + "bloom";
  const rose = art === "rose";
  const bouquet = rose && quantity > 1;
  const luxury = ["galaxy", "wings", "car", "phoenix", "castle", "crown", "yacht", "diamond"].includes(art);
  const curve = (inputRange: number[], outputRange: number[]) =>
    progress.interpolate({ inputRange, outputRange, extrapolate: "clamp" });
  const primarySize = bouquet ? size * .82 : size;
  const siblings = quantity >= 3 ? [-1, 1] : [-1];
  return (
    <View pointerEvents="none" accessible={false} style={[styles.center, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="48%" rx="50%" ry="47%">
            <Stop offset="0" stopColor={GIFT_COLORS[art]} stopOpacity=".6" />
            <Stop offset="1" stopColor={GIFT_COLORS[art]} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="50" cy="48" rx="50" ry="47" fill={`url(#${id})`} />
      </Svg>
      {luxury && [-1, 1].map(side => (
        <Animated.View key={side} testID="gift-prism" style={[styles.layer, {
          opacity: reduced ? .7 : curve([.19, .32, .55, .81], [0, 1, .9, 0]),
          transform: [
            { scaleX: side },
            { scale: reduced ? 1 : curve([.19, .37, .49, .81], [.28, 1.06, 1, .91]) },
            { rotate: reduced ? "0deg" : progress.interpolate({
              inputRange: [.19, .38, .81], outputRange: ["28deg", "-6deg", "0deg"], extrapolate: "clamp",
            }) },
          ],
        }]}>
          <Svg width={size} height={size} viewBox="0 0 100 100">
            <Path d="M56 77Q93 63 98 21Q89 33 73 37L89 12Q70 19 60 41Z"
              fill={GIFT_COLORS[art]} fillOpacity=".42" stroke="#FFF6C5" strokeWidth=".8" />
            <Path d="M56 77Q80 66 93 47L80 51L93 31L74 43L84 19L60 55Z" fill={GIFT_COLORS[art]} />
            <Path d="M58 74L81 27L72 50L87 39L71 58L84 54Z" fill="#FFF6C5" />
            <Path d="M86 63L89 68L86 74L83 68Z M72 6L74 10L72 14L70 10Z" fill="#FFEFC7" />
          </Svg>
        </Animated.View>
      ))}
      <Animated.View style={[styles.center, { width: size, height: size }, !reduced && {
        transform: [
          { translateX: curve([0, .08, .19, .26], [-travel, -.74 * travel, -.08 * travel, 0]) },
          { translateY: curve([0, .11, .26, .53, .78, 1], [.25 * size, -.23 * size, 0, -.02 * size, 0, .07 * size]) },
          { rotate: progress.interpolate({
            inputRange: [0, .13, .27, .39, 1],
            outputRange: art === "car" ? ["-4deg", "-6deg", "3deg", "0deg", "0deg"]
              : ["-28deg", "-9deg", "9deg", "0deg", "0deg"],
          }) },
          { scale: curve([0, .14, .26, .42, .83, 1], [.26, .55, 1.1, 1, 1, .84]) },
        ],
      }]}>
        {bouquet && siblings.map(side => (
          <Animated.View key={side} testID="gift-bouquet-stem" style={[styles.layer, {
            opacity: reduced ? 1 : curve([.25, .35], [0, 1]),
            transform: [
              { translateX: reduced ? side * size * .215 : curve([.23, .4, .52], [0, side * size * .25, side * size * .215]) },
              { translateY: size * .025 },
              { rotate: `${side * 32}deg` },
              { scale: reduced ? 1 : curve([.25, .47], [.15, 1]) },
            ],
          }]}>
            <GiftArtwork kind="rose" size={size * .72} />
          </Animated.View>
        ))}
        <Animated.View style={[styles.center, {
          transform: [
            { translateX: quantity === 2 && bouquet ? size * .11 : 0 },
            { translateY: bouquet ? -size * .078 : 0 },
            { scaleX: rose && !reduced ? curve([.18, .32, .43], [.49, 1.07, 1]) : 1 },
          ],
        }]}>
          <GiftArtwork kind={art} size={primarySize} />
          {rose && !reduced && [-1, 1].map(side => (
            <Animated.View key={side} testID="gift-opening-petal" style={[styles.layer, {
              opacity: curve([.26, .42], [1, 0]),
              transform: [
                { translateX: curve([.19, .44], [0, side * primarySize * .27]) },
                { translateY: curve([.25, .44], [0, primarySize * .18]) },
                { rotate: progress.interpolate({ inputRange: [.18, .44], outputRange: ["0deg", `${side * 72}deg`], extrapolate: "clamp" }) },
                { scaleX: -side },
              ],
            }]}><Petal size={primarySize} /></Animated.View>
          ))}
        </Animated.View>
        {bouquet && (
          <Animated.View testID="gift-bouquet-ribbon" style={[styles.layer, !reduced && {
            opacity: curve([.36, .41], [0, 1]),
            transform: [{ scale: curve([.35, .46, .53], [.65, 1.1, 1]) }],
          }]}><Silk size={size} /></Animated.View>
        )}
      </Animated.View>
      {!reduced && glints.slice(0, luxury || bouquet ? 4 : 2).map(([x, y, at, scale], index) => (
        <Animated.View key={index} style={[styles.layer, {
          opacity: curve([at, at + .07, at + .27], [0, 1, 0]),
          transform: [
            { translateX: curve([at, at + .29], [size * x * .64, size * x * 1.23]) },
            { translateY: curve([at, at + .29], [size * y * .74, size * (y - .07)]) },
            { scale: curve([at, at + .11, at + .29], [.3, 1.15, .12]) },
          ],
        }]}>
          <Svg width={size * scale} height={size * scale} viewBox="0 0 20 20">
            <Path d="M10 0Q11 9 20 10Q11 11 10 20Q9 11 0 10Q9 9 10 0Z" fill="#FFF6C5" />
          </Svg>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  layer: { position: "absolute" },
});
