import React, { memo, useId } from 'react';
import { Animated, StyleSheet } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

type Palette = Readonly<{ glow: string; accent: string }>;
export const VehicleGroundLight = memo(function VehicleGroundLight({ palette, width, height }: {
  palette: Palette; width: number; height: number;
}) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  return <Svg width={width} height={height} viewBox="0 0 340 78" preserveAspectRatio="none">
    <Defs>
      <RadialGradient id={id + 'shadow'}>
        <Stop offset="0" stopColor="#080910" stopOpacity=".91"/>
        <Stop offset=".62" stopColor="#080910" stopOpacity=".58"/>
        <Stop offset="1" stopColor="#080910" stopOpacity="0"/>
      </RadialGradient>
      <RadialGradient id={id + 'bounce'}>
        <Stop offset="0" stopColor={palette.glow} stopOpacity=".48"/>
        <Stop offset=".37" stopColor={palette.accent} stopOpacity=".32"/>
        <Stop offset="1" stopColor={palette.accent} stopOpacity="0"/>
      </RadialGradient>
      <LinearGradient id={id + 'floor'} x1="0%" y1="0%" x2="100%" y2="0%">
        <Stop offset="0" stopColor={palette.accent} stopOpacity="0"/>
        <Stop offset=".52" stopColor={palette.glow} stopOpacity=".64"/>
        <Stop offset="1" stopColor={palette.accent} stopOpacity="0"/>
      </LinearGradient>
    </Defs>
    <Ellipse cx="170" cy="36" rx="170" ry="36" fill={`url(#${id}bounce)`}/>
    <Ellipse cx="170" cy="31" rx="150" ry="27" fill={`url(#${id}shadow)`}/>
    <Path d="M13 43 Q142 48 327 44 Q203 54 13 43 Z M66 53 Q165 56 299 51 Q190 61 66 53 Z"
      fill={`url(#${id}floor)`}/>
  </Svg>;
});

export const VehicleRoadReflection = memo(function VehicleRoadReflection({ color, width, height }: {
  color: string; width: number; height: number;
}) {
  const id = 'road' + useId().replace(/[^a-z0-9]/gi, '');
  return <Svg width={width} height={height} viewBox="0 0 145 47" preserveAspectRatio="none">
    <Defs>
      <RadialGradient id={id + 'pool'}>
        <Stop offset="0" stopColor={color} stopOpacity=".72"/>
        <Stop offset=".39" stopColor={color} stopOpacity=".29"/>
        <Stop offset="1" stopColor={color} stopOpacity="0"/>
      </RadialGradient>
      <LinearGradient id={id + 'strip'} x1="0%" y1="0%" x2="100%" y2="0%">
        <Stop offset="0" stopColor={color} stopOpacity="0"/>
        <Stop offset=".5" stopColor="#FFFFFF" stopOpacity=".79"/>
        <Stop offset="1" stopColor={color} stopOpacity="0"/>
      </LinearGradient>
    </Defs>
    <Ellipse cx="72" cy="21" rx="72" ry="21" fill={`url(#${id}pool)`}/>
    <Path d="M4 17L136 15L88 18L4 17ZM32 24L117 22L83 25L32 24ZM58 29L96 28L79 30Z"
      fill={`url(#${id}strip)`}/>
  </Svg>;
});

export const VehicleLens = memo(function VehicleLens({ color, width, height }: {
  color: string; width: number; height: number;
}) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  return <Svg width={width} height={height} viewBox="0 0 150 68" preserveAspectRatio="none">
    <Defs>
      <RadialGradient id={id + 'bloom'}>
        <Stop offset="0" stopColor="#FFFFFF" stopOpacity=".93"/>
        <Stop offset=".22" stopColor={color} stopOpacity=".62"/>
        <Stop offset="1" stopColor={color} stopOpacity="0"/>
      </RadialGradient>
      <LinearGradient id={id + 'slit'} x1="0%" y1="0%" x2="100%" y2="0%">
        <Stop offset="0" stopColor={color} stopOpacity="0"/>
        <Stop offset=".5" stopColor="#FFFFFF" stopOpacity=".89"/>
        <Stop offset="1" stopColor={color} stopOpacity="0"/>
      </LinearGradient>
    </Defs>
    <Ellipse cx="75" cy="34" rx="61" ry="32" fill={`url(#${id}bloom)`}/>
    <Path d="M0 35 Q76 29 150 33 Q76 37 0 35 Z M75 14 L77 34 L74 54 L72 34 Z"
      fill={`url(#${id}slit)`}/>
  </Svg>;
});

/** A soft light sweep at camera cuts, contained within the room stage. */
export const VehicleLightSweep = memo(function VehicleLightSweep({ palette, alpha, translateX }: {
  palette: Palette; alpha: Animated.AnimatedInterpolation<number>; translateX: Animated.AnimatedInterpolation<number>;
}) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, {
    opacity: alpha, transform: [{ translateX }],
  }]}>
    <Svg width="100%" height="100%" viewBox="0 0 400 210" preserveAspectRatio="none">
      <Defs>
        <RadialGradient id={id + 'stage'}>
          <Stop offset="0" stopColor={palette.accent} stopOpacity=".65"/>
          <Stop offset=".44" stopColor={palette.accent} stopOpacity=".31"/>
          <Stop offset="1" stopColor={palette.accent} stopOpacity="0"/>
        </RadialGradient>
        <LinearGradient id={id + 'trace'} x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0" stopColor={palette.accent} stopOpacity="0"/>
          <Stop offset=".55" stopColor={palette.glow} stopOpacity=".66"/>
          <Stop offset="1" stopColor={palette.accent} stopOpacity="0"/>
        </LinearGradient>
      </Defs>
      <Ellipse cx="218" cy="129" rx="182" ry="79" fill={`url(#${id}stage)`}/>
      <Path d="M0 139 L384 105 L317 118 L0 144 Z M28 151 L384 123 L254 137 L28 153 Z M30 161 L387 143 L340 151 L30 163 Z"
        fill={`url(#${id}trace)`}/>
    </Svg>
  </Animated.View>;
});
