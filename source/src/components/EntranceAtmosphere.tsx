import React, { memo, useId, useMemo } from 'react';
import { Animated, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop, RadialGradient, Rect } from 'react-native-svg';
import { entrancePalette } from './entrancePlayback';

/** A few authored light planes, rather than a particle emitter or a second scene.
 * The original transparent hero remains the focus. No extra timer, RAF or rings.
 */
export const EntranceAtmosphere = memo(function EntranceAtmosphere({ phase, variant, visible, reducedMotion }: {
  phase: Animated.Value;
  variant: string;
  visible: boolean;
  reducedMotion: boolean;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const palette = entrancePalette(variant);
  const motion = useMemo(() => ({
    opacity: phase.interpolate({ inputRange: [0, .12, .3, .78, 1], outputRange: [0, .8, .58, .58, 0] }),
    translateY: phase.interpolate({ inputRange: [0, .22, .78, 1], outputRange: [8, 0, 0, -4] }),
  }), [phase]);
  return <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[StyleSheet.absoluteFill, { opacity: visible ? reducedMotion ? .42 : motion.opacity : 0,
      transform: reducedMotion ? [] : [{ translateY: motion.translateY }] }]}>
    <Svg width="100%" height="100%" viewBox="0 0 400 230" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={`${id}light`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={palette.glow} stopOpacity="0"/>
          <Stop offset=".48" stopColor={palette.glow} stopOpacity=".13"/>
          <Stop offset="1" stopColor={palette.glow} stopOpacity="0"/>
        </LinearGradient>
        <LinearGradient id={`${id}edge`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={palette.accent} stopOpacity="0"/>
          <Stop offset=".5" stopColor={palette.glow} stopOpacity=".55"/>
          <Stop offset="1" stopColor={palette.accent} stopOpacity="0"/>
        </LinearGradient>
      </Defs>
      <Path d="M130 0 L188 0 L244 230 L92 230 Z M214 0 L258 0 L316 230 L172 230 Z" fill={`url(#${id}light)`}/>
      <Path d="M18 142 L105 135 L105 136 L18 143 Z M295 95 L382 88 L382 89 L295 96 Z" fill={`url(#${id}edge)`}/>
    </Svg>
  </Animated.View>;
});

/** The palace atlas includes a rectangular patch of night sky. Feather its
 * boundary inside the moving camera so the steps blend into the room light. */
export const PalaceVignette = memo(function PalaceVignette() {
  const id = "palace"+useId().replace(/[^a-zA-Z0-9]/g, "");
  return <Svg width="150%" height="150%" style={{position:"absolute",left:"-25%",top:"-25%"}}>
    <Defs>
      <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
        <Stop offset="0" stopColor="#170F1D" stopOpacity="0"/>
        <Stop offset=".45" stopColor="#170F1D" stopOpacity="0"/>
        <Stop offset=".65" stopColor="#170F1D" stopOpacity=".91"/>
        <Stop offset=".78" stopColor="#170F1D" stopOpacity=".73"/>
        <Stop offset="1" stopColor="#170F1D" stopOpacity="0"/>
      </RadialGradient>
    </Defs>
    <Rect width="100%" height="100%" fill={`url(#${id})`}/>
  </Svg>;
});
