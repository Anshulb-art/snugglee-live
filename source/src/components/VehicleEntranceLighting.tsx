import React, { memo, useId } from 'react';
import { Animated, StyleSheet } from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import type { VehicleArt } from './vehicleEntranceMotion';

type Palette = Readonly<{ glow: string; accent: string }>;
export const VehicleGroundLight = memo(function VehicleGroundLight({ palette, width, height, asphalt = false }: {
  palette: Palette; width: number; height: number; asphalt?: boolean;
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
    <Path d={asphalt
      ? 'M17 44L141 43L167 45L61 46Z M89 48L215 47L169 49Z M198 44L318 41L249 45Z M161 53L270 50L216 53Z M127 56L179 56L158 57Z'
      : 'M13 43 Q142 48 327 44 Q203 54 13 43 Z M66 53 Q165 56 299 51 Q190 61 66 53 Z'}
      fillOpacity={asphalt ? .56 : 1} fill={`url(#${id}floor)`}/>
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

// Contact and highlight marks were measured on the 720×360 source plates,
// before Flight's side view is mirrored. Keeping these on the body transform
// makes the tyres stick to their shadows and the flare track actual chrome.
type Contact = readonly [x: number, y: number, halfWidth: number];
type Highlight = readonly [phase: number, x: number, y: number, intensity: number];
type Surface = { contacts: Contact[]; glints: Highlight[][] };
const surfaces: Partial<Record<VehicleArt, Surface>> = {
  'gilded-hypercar': {
    contacts: [[394, 337, 75], [651, 281, 61], [98, 318, 81]],
    glints: [
      [[.236, 500, 139, 0], [.302, 414, 139, .53], [.369, 359, 145, .94], [.462, 257, 180, .39], [.51, 206, 214, 0]],
      [[.556, 307, 74, 0], [.624, 387, 71, .8], [.69, 469, 74, .58], [.753, 525, 84, 0]],
    ],
  },
  'gold-convertible': {
    contacts: [[347, 337, 72], [650, 282, 69], [101, 311, 54]],
    glints: [
      [[.207, 635, 108, 0], [.317, 578, 130, .46], [.391, 505, 130, .98], [.465, 442, 122, .37], [.514, 380, 125, 0]],
      [[.575, 444, 123, 0], [.62, 468, 88, .61], [.68, 490, 60, .98], [.729, 429, 49, 0]],
    ],
  },
  'pearl-roadster': {
    contacts: [[382, 337, 72], [109, 291, 60], [589, 302, 53]],
    glints: [
      [[.231, 278, 75, 0], [.298, 307, 49, .49], [.37, 365, 41, .96], [.47, 424, 52, .47], [.514, 454, 95, 0]],
      [[.513, 157, 241, 0], [.633, 296, 272, .84], [.652, 296, 272, 0]],
      [[.668, 444, 276, 0], [.721, 562, 261, .73], [.792, 667, 250, 0]],
    ],
  },
  'obsidian-supercar': {
    contacts: [[365, 336, 66], [77, 302, 62], [638, 315, 58]],
    glints: [
      [[.18, 83, 91, 0], [.256, 195, 91, .53], [.316, 289, 86, .98], [.372, 410, 98, .51], [.445, 545, 154, 0]],
      [[.471, 211, 159, 0], [.559, 298, 185, .54], [.62, 375, 155, .93], [.743, 531, 220, 0]],
    ],
  },
  'flight-front': {
    contacts: [[210, 337, 76], [75, 298, 58], [619, 330, 75]],
    glints: [[[.076, 209, 98, 0], [.143, 369, 98, .92], [.209, 563, 104, 0]]],
  },
  'flight-side': {
    contacts: [[319, 337, 78], [639, 309, 70], [138, 321, 78]],
    glints: [
      [[.294, 607, 133, 0], [.369, 516, 104, .71], [.428, 420, 99, .98], [.535, 237, 151, 0]],
      [[.528, 538, 252, 0], [.585, 478, 263, .84], [.669, 384, 289, 0]],
    ],
  },
  'flight-rear': {
    contacts: [[438, 337, 72], [614, 216, 40], [146, 301, 65]],
    glints: [[[.738, 262, 51, 0], [.805, 375, 16, .87], [.886, 511, 31, 0]]],
  },
  'rosso-wings': {
    contacts: [[336, 338, 58], [149, 304, 48], [552, 318, 46]],
    glints: [
      // Only trace a raised door while its hinges are fully extended.
      [[.434, 207, 29, 0], [.481, 236, 103, 1], [.561, 272, 191, 0]],
      [[.526, 444, 46, 0], [.578, 470, 115, .95], [.642, 494, 190, 0]],
      [[.66, 319, 213, 0], [.74, 376, 214, .73], [.816, 453, 244, 0]],
    ],
  },
  'motor-trike': {
    contacts: [[153, 337, 84], [588, 297, 76], [430, 284, 54]],
    glints: [
      [[.233, 342, 245, 0], [.336, 387, 210, .86], [.427, 476, 182, 0]],
      [[.505, 455, 56, 0], [.584, 506, 37, .98], [.653, 541, 61, .47], [.734, 507, 103, 0]],
    ],
  },
  'midnight-motorcycle': {
    contacts: [[181, 337, 85], [574, 302, 68]],
    glints: [
      [[.189, 306, 60, 0], [.277, 261, 141, .82], [.363, 205, 239, 0]],
      [[.404, 387, 279, 0], [.492, 458, 272, .69], [.581, 529, 227, .95], [.717, 603, 218, 0]],
    ],
  },
  'street-motorcycle': {
    contacts: [[530, 316, 80], [181, 290, 76]],
    glints: [
      [[.19, 158, 55, 0], [.285, 237, 101, .8], [.362, 318, 118, 0]],
      [[.396, 304, 102, 0], [.503, 360, 55, .91], [.586, 425, 65, 0]],
      [[.594, 437, 36, 0], [.684, 514, 81, .76], [.765, 572, 120, 0]],
    ],
  },
};

export const TyreContact = memo(function TyreContact({ art, unit }: { art: VehicleArt; unit: number }) {
  const id = 'tyre' + useId().replace(/[^a-z0-9]/gi, '');
  const surface = surfaces[art];
  if (!surface) return null;
  const [[ax, ay], [bx, by]] = surface.contacts;
  const x = (ax + bx) / 2, y = (ay + by) / 2 - 7;
  const bank = Math.atan2(by - ay, bx - ax) * 180 / Math.PI;
  return <Svg width={720 * unit} height={180 * unit} viewBox="0 190 720 180" preserveAspectRatio="none">
    <Defs>
      <RadialGradient id={id}>
        <Stop offset="0" stopColor="#03030A" stopOpacity=".98"/>
        <Stop offset=".39" stopColor="#03030A" stopOpacity=".89"/>
        <Stop offset="1" stopColor="#03030A" stopOpacity="0"/>
      </RadialGradient>
    </Defs>
    <Ellipse cx={x} cy={y} rx={Math.hypot(ax - bx, ay - by) / 2 + 96} ry="42"
      transform={`rotate(${bank} ${x} ${y})`} fill={`url(#${id})`}/>
    {surface.contacts.map(([x, y, rx], i) =>
      <Ellipse key={i} cx={x} cy={y} rx={rx} ry={rx * .18} fill={`url(#${id})`}/>)}
  </Svg>;
});

// The open plate is transparent where the scissor doors were extracted.
// Back the moving panel with the missing pillar, seat and tinted window.
export const RossoGlass = memo(function RossoGlass({ unit }: { unit: number }) {
  const id = 'glass' + useId().replace(/[^a-z0-9]/gi, '');
  return <Svg width={720 * unit} height={220 * unit} viewBox="0 140 720 220">
    <Defs>
      <LinearGradient id={id} x1="20%" y1="0%" x2="95%" y2="100%">
        <Stop offset="0" stopColor="#171616"/>
        <Stop offset=".3" stopColor="#363437"/>
        <Stop offset=".53" stopColor="#16161B"/>
        <Stop offset="1" stopColor="#09090E"/>
      </LinearGradient>
    </Defs>
    <Path d="M183 178 Q234 142 316 144 L368 156 339 209 248 237 188 214Z" fill="#121216"/>
    <Path d="M209 170 Q253 144 319 145 L355 171 311 225 214 201Z" fill={`url(#${id})`}/>
    <Path d="M192 175 Q243 137 329 145 Q254 145 202 175Z" fill="#696069"/>
    <Path d="M232 168 Q244 143 263 158 L282 203 216 199Z" fill="#1B181D"/>
    <Path d="M297 144 L313 144 331 204 319 205Z" fill="#100F13"/>
    <Path d="M175 178 L215 165 Q237 202 309 203 L317 212 222 251 177 204Z" fill="#48070E"/>
  </Svg>;
});

// A single reflected point moves along each measured ridge. Only transforms
// and opacity are animated, with no animated paths or offscreen texture masks.
export const Coachwork = memo(function Coachwork({ art, phase, unit, color }: {
  art: VehicleArt; phase: Animated.Value; unit: number; color: string;
}) {
  const prefix = 'spec' + useId().replace(/[^a-z0-9]/gi, '');
  return surfaces[art]?.glints.map((keys, index) => {
    const id = prefix + '-' + index;
    const inputRange = keys.map(([p]) => p);
    const channel = (column: 1 | 2 | 3, multiplier = 1) => phase.interpolate({
      inputRange, outputRange: keys.map(key => key[column] * multiplier), extrapolate: 'clamp',
    });
    const width = 144 * unit, height = 72 * unit;
    return <Animated.View key={index} style={{
      position: 'absolute', width, height, left: -width / 2, top: -height / 2, opacity: channel(3),
      transform: [{ translateX: channel(1, unit) }, { translateY: channel(2, unit) }],
    }}>
      <Svg width={width} height={height} viewBox="0 0 144 72">
        <Defs>
          <RadialGradient id={id}>
            <Stop offset="0" stopColor="#FFFFFF"/>
            <Stop offset=".13" stopColor="#FFFFFF" stopOpacity=".98"/>
            <Stop offset=".32" stopColor={color} stopOpacity=".57"/>
            <Stop offset="1" stopColor={color} stopOpacity="0"/>
          </RadialGradient>
        </Defs>
        <Ellipse cx="72" cy="36" rx="38" ry="33" fill={`url(#${id})`}/>
        <Ellipse cx="72" cy="36" rx="72" ry="4" fill={`url(#${id})`}/>
        <Path d="M56 11 Q72 34 75 33 L87 26 Q75 36 77 41 L88 61 Q72 38 68 39 L58 46 Q69 37 67 32Z"
          fill="#FFFFFA" fillOpacity=".87"/>
      </Svg>
    </Animated.View>;
  }) ?? null;
});
