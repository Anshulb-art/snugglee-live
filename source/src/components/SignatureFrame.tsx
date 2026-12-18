import React, { memo, useMemo } from "react";
import { Animated, Image, View } from "react-native";
import { signatureFrameMotion, type SignatureLayer } from "./signatureFrameMotion";

// Eager Metro paths, lazy module initialization. The wearable uses the
// existing seat clock, including background, accessibility and still states.
const pieces = {
  victory_laurel: { ring: require("../../assets/frames/victory_laurel.png"), light: require("../../assets/frames/victory_laurel-light.png") },
  frost_regalia: { ring: require("../../assets/frames/frost_regalia.png"), light: require("../../assets/frames/frost_regalia-light.png") },
  sakura_blush: { ring: require("../../assets/frames/sakura_blush.png"), light: require("../../assets/frames/sakura_blush-light.png") },
  jade_guardian: { ring: require("../../assets/frames/jade_guardian.png"), light: require("../../assets/frames/jade_guardian-light.png") },
  amethyst_orbit: { ring: require("../../assets/frames/amethyst_orbit.png"), light: require("../../assets/frames/amethyst_orbit-light.png") },
  ruby_phoenix: { ring: require("../../assets/frames/ruby_phoenix.png"), light: require("../../assets/frames/ruby_phoenix-light.png") },
} as const;
const accents = {
  twinkle: require("../../assets/frames/twinkle.png"),
  flake: require("../../assets/frames/flake.png"),
  petal: require("../../assets/frames/petal.png"),
  diamond: require("../../assets/frames/diamond.png"),
  cinder: require("../../assets/frames/cinder.png"),
};

type Props = { art: string; size: number; phase: Animated.Value | null };
export const SignatureFrame = memo(function SignatureFrame({ art, size, phase }: Props) {
  const piece = pieces[art as keyof typeof pieces];
  return useFrameLayers(size, phase, piece?.light, art, signatureFrameMotion, piece?.ring);
});

export function useFrameLayers<T extends string>(size: number, phase: Animated.Value | null, light: number, art: T, motion: (key: T) => SignatureLayer[], ring: number, height = size) {
  const layers = useMemo(() => {
    if (!phase || !ring) return [];
    return motion(art).map(({ sprite, frames }, index) => {
      const inputRange = frames.map(f => f[0]);
      const track = (field: number, multiplier = 1) => phase.interpolate({
        inputRange, outputRange: frames.map(f => f[field] * multiplier), extrapolate: "clamp",
      });
      const rotation = phase.interpolate({
        inputRange, outputRange: frames.map(f => f[4] + "deg"), extrapolate: "clamp",
      });
      const base = Math.max(...frames.map(f => f[3]));
      const diameter = size * base;
      const source = sprite === "light" ? light : accents[sprite];
      return (
        <Animated.Image key={index} accessible={false} source={source} resizeMode="contain" fadeDuration={0}
          style={{
            position: "absolute", left: -diameter / 2, top: -diameter / 2,
            width: diameter, height: diameter, opacity: track(5),
            transform: [
              { translateX: track(1, size) }, { translateY: track(2, size) },
              { rotate: rotation }, { scale: track(3, 1 / base) },
            ],
          }}
        />
      );
    });
  }, [art, ring, light, motion, size, phase]);
  if (!ring) return null;
  return (
    <View style={{ width: size, height }} accessible={false} pointerEvents="none">
      <Image accessible={false} source={ring} resizeMode="contain" fadeDuration={0}
        style={{ width: size, height }} />
      {layers}
    </View>
  );
}
