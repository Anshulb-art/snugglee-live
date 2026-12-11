import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient as SvgLinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Crown, Gem, Plane, Shield, Sparkles, Zap } from 'lucide-react-native';
import { safeRNChild } from './SafeRNChild';

export type EntranceVehicleVariant = 'hypercar' | 'private_jet' | 'royal_limo' | 'star_cruiser';

type VariantSpec = {
  title: string;
  kicker: string;
  subtitle: string;
  badge: string;
  bg: [string, string, string];
  accent: [string, string, string];
  icon: 'zap' | 'plane' | 'crown' | 'gem';
};

const specs: Record<EntranceVehicleVariant, VariantSpec> = {
  hypercar: {
    title: 'NEON GT // SIGNATURE',
    kicker: 'EPIC ARRIVAL',
    subtitle: 'Carbon silhouette · laser roadway · twin-turbo light trail',
    badge: 'GT',
    bg: ['#020510', '#09142A', '#03040A'],
    accent: ['#75F4FF', '#6A59FF', '#F3FBFF'],
    icon: 'zap',
  },
  private_jet: {
    title: 'AURORA JET // EXECUTIVE',
    kicker: 'LEGENDARY ARRIVAL',
    subtitle: 'Private runway · cabin glow · long-range sky trail',
    badge: 'JET',
    bg: ['#050511', '#15102B', '#02050B'],
    accent: ['#D4C7FF', '#6CEBFF', '#FFFFFF'],
    icon: 'plane',
  },
  royal_limo: {
    title: 'SOVEREIGN ONE // ROYAL',
    kicker: 'MYTHIC ARRIVAL',
    subtitle: 'Black-gold motorcade · ceremonial beam · sovereign identity',
    badge: 'SV',
    bg: ['#0A0702', '#24170A', '#030303'],
    accent: ['#FFE39C', '#BF7A1E', '#FFF8D7'],
    icon: 'crown',
  },
  star_cruiser: {
    title: 'ORBITAL CRUISER // MYTHIC',
    kicker: 'COSMIC ARRIVAL',
    subtitle: 'Ion drive · orbital glass · deep-space signature trail',
    badge: 'OR',
    bg: ['#020610', '#0A1730', '#05020C'],
    accent: ['#7CF6FF', '#9D6DFF', '#F7ECFF'],
    icon: 'gem',
  },
};

/**
 * Original Snugglee cinematic entrance.
 * Room playback is one-shot by default. Compact catalog previews loop intentionally.
 */
export function VehicleEntranceEffect({
  variant = 'hypercar',
  compact = false,
  loop = compact,
  onComplete,
}: {
  variant?: EntranceVehicleVariant;
  compact?: boolean;
  loop?: boolean;
  onComplete?: () => void;
}) {
  const progress = useRef(new Animated.Value(0)).current;
  const spec = specs[variant];

  useEffect(() => {
    progress.stopAnimation();
    progress.setValue(0);
    const play = () => Animated.timing(progress, {
      toValue: 1,
      duration: compact ? 2500 : 3900,
      easing: Easing.bezier(0.16, 0.86, 0.22, 1),
      useNativeDriver: true,
    });
    const animation = loop
      ? Animated.loop(Animated.sequence([play(), Animated.delay(450), Animated.timing(progress, { toValue: 0, duration: 0, useNativeDriver: true })]))
      : play();
    animation.start(({ finished }) => {
      if (finished && !loop) onComplete?.();
    });
    return () => animation.stop();
  }, [compact, loop, onComplete, progress, variant]);

  const vehicleX = progress.interpolate({
    inputRange: [0, 0.08, 0.56, 0.72, 0.9, 1],
    outputRange: [compact ? 220 : 460, compact ? 180 : 390, 10, -6, 0, compact ? -10 : -24],
  });
  const vehicleY = progress.interpolate({
    inputRange: [0, 0.55, 0.72, 1],
    outputRange: variant === 'private_jet' || variant === 'star_cruiser' ? [46, -8, -2, -4] : [16, 1, 0, 0],
  });
  const vehicleScale = progress.interpolate({ inputRange: [0, 0.52, 0.72, 1], outputRange: [0.72, 0.96, 1.06, 1] });
  const vehicleOpacity = progress.interpolate({ inputRange: [0, 0.06, 0.86, 1], outputRange: [0, 1, 1, 0] });
  const sceneOpacity = progress.interpolate({ inputRange: [0, 0.05, 0.9, 1], outputRange: [0, 1, 1, 0] });
  const glowScale = progress.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.5, 1.18, 1.36] });
  const titleY = progress.interpolate({ inputRange: [0, 0.55, 0.72, 1], outputRange: [20, 20, 0, -2] });
  const titleOpacity = progress.interpolate({ inputRange: [0, 0.54, 0.68, 0.93, 1], outputRange: [0, 0, 1, 1, 0] });
  const streakX = progress.interpolate({ inputRange: [0, 1], outputRange: [compact ? -160 : -360, compact ? 260 : 520] });
  const flashOpacity = progress.interpolate({ inputRange: [0, 0.54, 0.61, 0.69, 1], outputRange: [0, 0, 0.42, 0, 0] });

  const particles = useMemo(() => Array.from({ length: compact ? 10 : 22 }, (_, i) => ({
    left: `${4 + ((i * 43) % 91)}%`,
    top: `${8 + ((i * 29) % 63)}%`,
    size: 2 + (i % 3),
    alpha: 0.22 + (i % 5) * 0.1,
  })), [compact]);

  return (
    <Animated.View pointerEvents="none" style={[s.scene, compact && s.sceneCompact, { opacity: sceneOpacity }]}>
      {compact ? <LinearGradient colors={spec.bg} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill}/> : null}
      {compact ? <SceneArchitecture variant={variant} accent={spec.accent}/> : null}
      {safeRNChild(particles.map((p, i) => (
        <View key={i} style={[s.star, { left: p.left as any, top: p.top as any, width: p.size, height: p.size, borderRadius: p.size / 2, opacity: p.alpha, backgroundColor: spec.accent[i % 3] }]}/>
      )))}
      <Animated.View style={[s.horizonGlow, { backgroundColor: spec.accent[0], opacity: vehicleOpacity, transform: [{ scaleX: glowScale }] }]}/>
      <Animated.View style={[s.motionStreak, { backgroundColor: spec.accent[0], opacity: vehicleOpacity, transform: [{ translateX: streakX }, { skewX: '-22deg' }] }]}/>
      <Animated.View style={[s.motionStreakThin, { backgroundColor: spec.accent[1], opacity: vehicleOpacity, transform: [{ translateX: streakX }, { skewX: '-22deg' }] }]}/>
      <Animated.View style={[s.vehicle, compact && s.vehicleCompact, { opacity: vehicleOpacity, transform: [{ translateX: vehicleX }, { translateY: vehicleY }, { scale: vehicleScale }] }]}>
        <VehicleArt variant={variant} compact={compact}/>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: spec.accent[2], opacity: flashOpacity }]}/>
      <Animated.View style={[s.identity, compact && s.identityCompact, { opacity: titleOpacity, transform: [{ translateY: titleY }] }]}>
        <View style={[s.badge, { borderColor: spec.accent[0], backgroundColor: `${spec.bg[1]}EE` }]}>
          {safeRNChild(iconFor(spec.icon, spec.accent[0], compact ? 12 : 15))}
          <Text style={[s.badgeText, { color: spec.accent[0] }]}>{spec.badge}</Text>
        </View>
        <Text style={[s.kicker, compact && s.kickerCompact, { color: spec.accent[0] }]}>{spec.kicker}</Text>
        <Text style={[s.title, compact && s.titleCompact]} numberOfLines={1}>{spec.title}</Text>
        {safeRNChild(!compact ? <Text style={s.subtitle}>{spec.subtitle}</Text> : null)}
      </Animated.View>
      {safeRNChild(!compact ? <View style={s.signatureRail}><View style={[s.signatureDot, { backgroundColor: spec.accent[0] }]}/><Text style={s.signatureText}>SNUGGLEE SIGNATURE MOTION</Text><View style={[s.signatureDot, { backgroundColor: spec.accent[1] }]}/></View> : null)}
    </Animated.View>
  );
}

function iconFor(kind: VariantSpec['icon'], color: string, size: number) {
  if (kind === 'plane') return <Plane size={size} color={color}/>;
  if (kind === 'crown') return <Crown size={size} color={color}/>;
  if (kind === 'gem') return <Gem size={size} color={color}/>;
  return <Zap size={size} color={color}/>;
}

function SceneArchitecture({ variant, accent }: { variant: EntranceVehicleVariant; accent: [string, string, string] }) {
  const royal = variant === 'royal_limo';
  const sky = variant === 'private_jet' || variant === 'star_cruiser';
  return (
    <Svg width="100%" height="100%" viewBox="0 0 420 420" style={StyleSheet.absoluteFill}>
      <Defs>
        <SvgLinearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={accent[0]} stopOpacity={0.13}/>
          <Stop offset="0.4" stopColor="#09101D" stopOpacity={0.2}/>
          <Stop offset="1" stopColor="#000" stopOpacity={0.78}/>
        </SvgLinearGradient>
        <RadialGradient id="halo" cx="50%" cy="47%" rx="56%" ry="50%">
          <Stop offset="0" stopColor={accent[0]} stopOpacity={0.23}/>
          <Stop offset="0.55" stopColor={accent[1]} stopOpacity={0.08}/>
          <Stop offset="1" stopColor="#000" stopOpacity={0}/>
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="420" height="420" fill="url(#halo)"/>
      <G opacity={sky ? 0.58 : 0.9}>
        {safeRNChild([18, 52, 92, 122, 164, 198, 244, 277, 318, 352, 386].map((x, i) => {
          const h = 44 + ((i * 31) % 102);
          return <Rect key={x} x={x} y={214 - h} width={22 + (i % 3) * 8} height={h} rx="2" fill={royal ? '#17140F' : '#08121D'} stroke={accent[i % 2]} strokeOpacity={0.14}/>;
        }))}
        {safeRNChild(Array.from({ length: 36 }, (_, i) => <Rect key={i} x={22 + ((i * 47) % 374)} y={92 + ((i * 23) % 104)} width="2" height="4" rx="1" fill={accent[i % 3]} opacity={0.46}/>))}
      </G>
      <Path d="M0 218 H420" stroke={accent[0]} strokeWidth="1.8" opacity={0.55}/>
      <Path d="M0 222 H420" stroke="#FFF" strokeWidth="0.5" opacity={0.18}/>
      <Path d="M0 420 L210 218 L420 420 Z" fill="url(#floor)"/>
      <G opacity={0.34}>
        {safeRNChild([-220, -160, -105, -58, -20, 20, 58, 105, 160, 220].map((dx, i) => <Path key={dx} d={`M210 218 L${210 + dx} 420`} stroke={accent[i % 2]} strokeWidth="0.7"/>))}
        {safeRNChild([242, 270, 302, 340, 383].map((y, i) => <Path key={y} d={`M${Math.max(0, 210 - (y - 218) * 1.04)} ${y} H${Math.min(420, 210 + (y - 218) * 1.04)}`} stroke={accent[(i + 1) % 2]} strokeWidth="0.7"/>))}
      </G>
      {safeRNChild(royal ? <G opacity={0.55}><Path d="M38 225 C70 192 104 174 139 164" stroke={accent[1]} strokeWidth="2"/><Path d="M382 225 C350 192 316 174 281 164" stroke={accent[1]} strokeWidth="2"/><Circle cx="138" cy="164" r="3" fill={accent[2]}/><Circle cx="282" cy="164" r="3" fill={accent[2]}/></G> : null)}
    </Svg>
  );
}

function VehicleArt({ variant, compact }: { variant: EntranceVehicleVariant; compact: boolean }) {
  if (variant === 'private_jet') return <PrivateJet compact={compact}/>;
  if (variant === 'royal_limo') return <RoyalLimo compact={compact}/>;
  if (variant === 'star_cruiser') return <StarCruiser compact={compact}/>;
  return <Hypercar compact={compact}/>;
}

function Hypercar({ compact }: { compact: boolean }) {
  const w = compact ? 250 : 390;
  const h = compact ? 118 : 186;
  return (
    <Svg width={w} height={h} viewBox="0 0 390 186">
      <Defs>
        <SvgLinearGradient id="hcBody" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#E7FEFF"/><Stop offset="0.18" stopColor="#65EFFF"/><Stop offset="0.53" stopColor="#3153B9"/><Stop offset="0.82" stopColor="#8C5CFF"/><Stop offset="1" stopColor="#17152C"/></SvgLinearGradient>
        <SvgLinearGradient id="hcGlass" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#D8FBFF" stopOpacity={0.82}/><Stop offset="0.45" stopColor="#2E6A88" stopOpacity={0.76}/><Stop offset="1" stopColor="#050B17" stopOpacity={0.97}/></SvgLinearGradient>
        <RadialGradient id="hcGlow"><Stop offset="0" stopColor="#6CF6FF" stopOpacity={0.75}/><Stop offset="1" stopColor="#6CF6FF" stopOpacity={0}/></RadialGradient>
      </Defs>
      <Ellipse cx="198" cy="150" rx="154" ry="18" fill="#000" opacity={0.62}/>
      <Ellipse cx="198" cy="151" rx="138" ry="13" fill="url(#hcGlow)" opacity={0.25}/>
      <Path d="M32 129 C39 105 60 94 104 88 L148 50 C160 40 178 35 203 35 L260 38 C279 39 292 47 309 67 L329 88 C348 91 361 102 365 122 L354 139 L47 139 C35 137 28 133 32 129 Z" fill="url(#hcBody)"/>
      <Path d="M153 58 L183 44 L255 46 C270 47 282 54 295 70 L136 70 Z" fill="url(#hcGlass)"/>
      <Path d="M139 72 H307" stroke="#B9F8FF" strokeWidth="2.2" opacity={0.7}/>
      <Path d="M52 111 C91 98 117 96 150 95" stroke="#D9FFFF" strokeWidth="4.2" strokeLinecap="round" opacity={0.88}/>
      <Path d="M48 118 C87 107 114 106 146 105" stroke="#57E8FF" strokeWidth="1.5" strokeLinecap="round" opacity={0.75}/>
      <Path d="M306 80 L341 93 L351 108 L314 107 Z" fill="#0B1020" opacity={0.72}/>
      <Rect x="326" y="94" width="26" height="7" rx="3.5" fill="#F5FFFF"/>
      <Rect x="329" y="102" width="20" height="2.5" rx="1.2" fill="#6DF4FF"/>
      <Path d="M120 89 L265 88" stroke="#FFFFFF" strokeWidth="1" opacity={0.4}/>
      <Path d="M188 42 L176 71" stroke="#D2FBFF" strokeWidth="1.5" opacity={0.55}/>
      <Path d="M267 46 L252 71" stroke="#C9F6FF" strokeWidth="1.5" opacity={0.35}/>
      <Circle cx="100" cy="137" r="28" fill="#080B11"/><Circle cx="100" cy="137" r="20" fill="#18243B"/><Circle cx="100" cy="137" r="13" fill="#66EEFF"/><Circle cx="100" cy="137" r="6" fill="#07101D"/>
      <Circle cx="298" cy="137" r="28" fill="#080B11"/><Circle cx="298" cy="137" r="20" fill="#201C44"/><Circle cx="298" cy="137" r="13" fill="#8E6FFF"/><Circle cx="298" cy="137" r="6" fill="#0A0A18"/>
      <Path d="M73 137 H127 M100 110 V164" stroke="#DFFFFF" strokeWidth="1" opacity={0.55}/>
      <Path d="M271 137 H325 M298 110 V164" stroke="#F6EEFF" strokeWidth="1" opacity={0.45}/>
      <Path d="M145 128 H256" stroke="#74EBFF" strokeWidth="3" opacity={0.55}/>
    </Svg>
  );
}

function PrivateJet({ compact }: { compact: boolean }) {
  const w = compact ? 250 : 400;
  const h = compact ? 118 : 190;
  return (
    <Svg width={w} height={h} viewBox="0 0 400 190">
      <Defs>
        <SvgLinearGradient id="jetBody" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FFFFFF"/><Stop offset="0.36" stopColor="#DDE8FF"/><Stop offset="0.72" stopColor="#8A9BC5"/><Stop offset="1" stopColor="#47506F"/></SvgLinearGradient>
        <SvgLinearGradient id="jetWing" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#EAF7FF"/><Stop offset="1" stopColor="#64749C"/></SvgLinearGradient>
      </Defs>
      <Ellipse cx="206" cy="144" rx="145" ry="15" fill="#000" opacity={0.52}/>
      <Path d="M27 112 L168 92 L221 31 L249 32 L219 88 L333 98 C359 100 377 111 382 121 C371 133 350 139 319 139 L210 136 L239 163 L215 165 L167 137 L76 133 Z" fill="url(#jetBody)"/>
      <Path d="M126 99 L166 55 L185 55 L166 94 Z" fill="url(#jetWing)"/>
      <Path d="M221 43 L241 43 L216 89 L196 90 Z" fill="#F5FAFF" opacity={0.82}/>
      <Path d="M141 101 L255 97 L216 124 L101 127 Z" fill="#A4B3D9" opacity={0.62}/>
      <Path d="M61 116 L336 108" stroke="#6DEBFF" strokeWidth="3.2" opacity={0.86}/>
      <Path d="M64 122 L327 115" stroke="#8B75FF" strokeWidth="1.5" opacity={0.58}/>
      {safeRNChild([0, 1, 2, 3, 4, 5].map(i => <Ellipse key={i} cx={264 + i * 15} cy={108 + i * 0.8} rx="4.5" ry="3" fill="#17314A"/>))}
      <Path d="M337 99 C355 101 369 108 378 118" stroke="#FFFFFF" strokeWidth="2" opacity={0.58}/>
      <Circle cx="104" cy="124" r="5" fill="#B9F8FF"/><Circle cx="339" cy="120" r="4" fill="#84F6FF"/>
    </Svg>
  );
}

function RoyalLimo({ compact }: { compact: boolean }) {
  const w = compact ? 250 : 395;
  const h = compact ? 118 : 186;
  return (
    <Svg width={w} height={h} viewBox="0 0 395 186">
      <Defs>
        <SvgLinearGradient id="rlBody" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#FFF5C8"/><Stop offset="0.2" stopColor="#D8A94E"/><Stop offset="0.48" stopColor="#3B2B16"/><Stop offset="0.7" stopColor="#0A0A0B"/><Stop offset="1" stopColor="#9E6820"/></SvgLinearGradient>
        <SvgLinearGradient id="rlGlass" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#7D92AB"/><Stop offset="0.5" stopColor="#182334"/><Stop offset="1" stopColor="#05070B"/></SvgLinearGradient>
      </Defs>
      <Ellipse cx="199" cy="150" rx="161" ry="18" fill="#000" opacity={0.7}/>
      <Path d="M27 128 C36 103 60 91 111 87 L151 55 C161 47 177 42 196 42 L266 44 C286 45 302 53 318 72 L339 91 C358 94 371 104 378 124 L366 140 L42 140 C31 137 24 133 27 128 Z" fill="url(#rlBody)"/>
      <Path d="M158 62 L194 50 L262 52 C277 53 290 61 304 78 L145 78 Z" fill="url(#rlGlass)"/>
      <Rect x="154" y="81" width="7" height="44" rx="2" fill="#B07B2B"/>
      <Rect x="230" y="80" width="7" height="46" rx="2" fill="#9D6A25"/>
      <Path d="M48 116 H337" stroke="#E4B55B" strokeWidth="2" opacity={0.62}/>
      <Path d="M62 106 C92 98 113 96 136 95" stroke="#FFF3B0" strokeWidth="4" strokeLinecap="round" opacity={0.84}/>
      <Rect x="338" y="100" width="27" height="7" rx="3" fill="#FFF0A5"/>
      <Circle cx="100" cy="138" r="28" fill="#08090B"/><Circle cx="100" cy="138" r="19" fill="#201B13"/><Circle cx="100" cy="138" r="12" fill="#D4A64D"/><Circle cx="100" cy="138" r="5" fill="#08090B"/>
      <Circle cx="309" cy="138" r="28" fill="#08090B"/><Circle cx="309" cy="138" r="19" fill="#201B13"/><Circle cx="309" cy="138" r="12" fill="#D4A64D"/><Circle cx="309" cy="138" r="5" fill="#08090B"/>
      <Path d="M174 47 C190 34 212 33 232 45" stroke="#FFE7A0" strokeWidth="2.2" opacity={0.65}/>
      <Polygon points="195,42 202,31 210,42" fill="#EBC76D" opacity={0.85}/>
    </Svg>
  );
}

function StarCruiser({ compact }: { compact: boolean }) {
  const w = compact ? 250 : 400;
  const h = compact ? 118 : 190;
  return (
    <Svg width={w} height={h} viewBox="0 0 400 190">
      <Defs>
        <SvgLinearGradient id="scBody" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#ECFFFF"/><Stop offset="0.28" stopColor="#77F3FF"/><Stop offset="0.62" stopColor="#6B64D8"/><Stop offset="1" stopColor="#291C56"/></SvgLinearGradient>
        <RadialGradient id="scCore"><Stop offset="0" stopColor="#FFFFFF"/><Stop offset="0.35" stopColor="#82F7FF"/><Stop offset="1" stopColor="#5A49D9" stopOpacity={0}/></RadialGradient>
      </Defs>
      <Ellipse cx="205" cy="145" rx="150" ry="17" fill="#000" opacity={0.58}/>
      <Ellipse cx="205" cy="144" rx="129" ry="12" fill="#70F7FF" opacity={0.16}/>
      <Path d="M26 116 L101 84 L163 47 L271 57 L357 105 L323 137 L92 137 Z" fill="url(#scBody)"/>
      <Path d="M161 58 L250 67 L288 92 L137 88 Z" fill="#091428" opacity={0.9}/>
      <Path d="M114 88 L81 63 L143 75 Z" fill="#A5F9FF" opacity={0.7}/>
      <Path d="M296 92 L344 73 L379 101 L352 127 Z" fill="#8A6DFF" opacity={0.82}/>
      <Path d="M42 115 L89 96 L82 130 L36 130 Z" fill="#74F7FF" opacity={0.86}/>
      <Ellipse cx="112" cy="113" rx="7" ry="5" fill="#D4FFFF"/><Ellipse cx="139" cy="111" rx="7" ry="5" fill="#8AF7FF"/><Ellipse cx="166" cy="109" rx="7" ry="5" fill="#8AF7FF"/><Ellipse cx="193" cy="107" rx="7" ry="5" fill="#A394FF"/>
      <Circle cx="250" cy="107" r="32" fill="url(#scCore)" opacity={0.72}/>
      <Path d="M79 132 H320" stroke="#7BF8FF" strokeWidth="2.4" opacity={0.7}/>
      <Path d="M111 124 H302" stroke="#B7A7FF" strokeWidth="1.3" opacity={0.48}/>
    </Svg>
  );
}

const s = StyleSheet.create({
  scene: { width: '100%', maxWidth: 520, height: 430, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  sceneCompact: { height: 150, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  star: { position: 'absolute' },
  horizonGlow: { position: 'absolute', left: '12%', right: '12%', top: '51%', height: 2, shadowColor: '#8AF7FF', shadowOpacity: 1, shadowRadius: 18 },
  motionStreak: { position: 'absolute', left: -300, top: '56%', width: 330, height: 9, borderRadius: 9, shadowColor: '#6CF3FF', shadowOpacity: 0.9, shadowRadius: 18 },
  motionStreakThin: { position: 'absolute', left: -280, top: '60%', width: 260, height: 3, borderRadius: 3, shadowColor: '#8A6DFF', shadowOpacity: 0.8, shadowRadius: 12 },
  vehicle: { position: 'absolute', left: 0, right: 0, top: 116, alignItems: 'center', justifyContent: 'center' },
  vehicleCompact: { top: 27 },
  identity: { position: 'absolute', left: 24, right: 24, bottom: 38, alignItems: 'center' },
  identityCompact: { bottom: 8 },
  badge: { minWidth: 48, height: 24, borderRadius: 12, borderWidth: 1, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  badgeText: { fontSize: 7, fontWeight: '900', letterSpacing: 1.2 },
  kicker: { fontSize: 8, fontWeight: '900', letterSpacing: 2.2, marginTop: 8 },
  kickerCompact: { fontSize: 6, marginTop: 4, letterSpacing: 1.4 },
  title: { color: '#FFFFFF', fontSize: 19, fontWeight: '900', letterSpacing: 1, marginTop: 4, textShadowColor: 'rgba(0,0,0,0.86)', textShadowRadius: 10 },
  titleCompact: { fontSize: 10.5, marginTop: 1, letterSpacing: 0.55 },
  subtitle: { color: 'rgba(255,255,255,0.65)', fontSize: 8.5, fontWeight: '700', marginTop: 5, textAlign: 'center' },
  signatureRail: { position: 'absolute', bottom: 14, flexDirection: 'row', alignItems: 'center', gap: 7 },
  signatureDot: { width: 4, height: 4, borderRadius: 2 },
  signatureText: { color: 'rgba(255,255,255,0.36)', fontSize: 6, fontWeight: '900', letterSpacing: 1.4 },
});
