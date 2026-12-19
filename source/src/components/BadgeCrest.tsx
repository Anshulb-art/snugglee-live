import React, { memo, useEffect, useId, useRef } from 'react';
import { AccessibilityInfo, Animated, AppState, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { gifterAward, GifterMedal } from './GifterMedal';
import { VerificationBadge } from './VerificationBadge';

type BadgeProps = { artworkKey: string; name?: string; size?: number; reveal?: boolean };
const palettes = {
  crown: ['#FFE193', '#D67812', '#691F3A'],
  mic: ['#9AFFFF', '#04AAAF', '#113669'],
  heart: ['#FFD4D4', '#FC4F80', '#720E60'],
  flame: ['#FFE68A', '#FF6929', '#8A1640'],
  cup: ['#FBE6FF', '#915BFF', '#341966'],
  star: ['#C6F6FF', '#4489FB', '#202177'],
  moon: ['#FEE4FF', '#C464E5', '#462371'],
};

const levelKey = /^level_(user|host|gifter)_([1-9]0|100)$/;
function motif(key: string, name?: string): keyof typeof palettes {
  // The legacy staff_welcome_host and snugglee_verified rows share an art key.
  if (key === 'mic' || key.startsWith('level_host_') || name === 'Rising Host') return 'mic';
  if (key === 'gifter' || key.startsWith('level_gifter_')) return 'heart';
  if (key === 'champion') return name === 'Room Star' ? 'mic' : 'cup';
  if (key === 'crown' || key === 'founder') return 'crown';
  if (key === 'streak') return 'flame';
  if (key === 'spark') return 'moon';
  return 'star';
}

export function badgeMeaning(artworkKey: string, name: string) {
  const match = levelKey.exec(artworkKey);
  if (match) return `Awarded for reaching level ${match[2]} on the ${match[1]} track.`;
  if (artworkKey === 'verified' && name === 'Verified') return 'Account verification is confirmed by Snugglee. Equipping a badge cannot verify an account.';
  if (name === 'Event Champion') return 'Awarded by Snugglee staff for a verified event win.';
  if (name === 'Rising Host') return 'Recognizes a new host who led a successful community session.';
  if (name === 'Room Star') return 'Recognizes outstanding room hosting.';
  if (artworkKey === 'gifter') return 'Recognizes gifts and support for creators.';
  if (artworkKey === 'spark') return 'Recognizes participation in the community.';
  if (artworkKey === 'founder') return 'Commemorates the founding of Snugglee.';
  return 'A collectible awarded by Snugglee.';
}

// Shared enamel dies. The dark edge and bright facets keep symbols legible on small portraits.
function Cameo({ kind, gold, tint, shadow }: { kind: keyof typeof palettes; gold: string; tint: string; shadow: string }) {
  switch (kind) {
    case 'mic': return <>
      <Path d="M53 51a11 11 0 0 1 22 0v12a11 11 0 0 1-22 0Z" fill={gold} stroke="#FFFCD9" strokeWidth="1.5"/>
      <Path d="M54 54h6m-6 6h6m8-6h6m-6 6h6" stroke={shadow} strokeLinecap="round" strokeWidth="2.2"/>
      <Path d="M47 61v2a17 17 0 0 0 34 0v-2m-17 19v7m-8 0h16" fill="none" stroke="#FFF2BC" strokeWidth="4" strokeLinecap="round"/>
      <Path d="M57 48q1-4 6-5" fill="none" stroke="white" strokeWidth="2.4" strokeLinecap="round"/>
    </>;
    case 'heart': return <>
      <Path d="M64 85C45 70 40 64 41 55C42 42 57 39 64 50C71 39 86 42 87 55C88 64 83 70 64 85Z" fill={gold} stroke="#FFF4CE" strokeWidth="2"/>
      <Path d="M64 79L48 62L50 51L57 50L64 57L71 50L78 51L80 62Z" fill={tint}/>
      <Path d="M48 62L64 57L80 62L64 79Z" fill="#EF3964"/><Path d="M64 57L70 63L64 79L58 63Z" fill="#FFB995"/>
      <Path d="M70 63L80 62L64 79Z" fill={shadow}/><Path d="M51 53L57 52L63 57L53 60Z" fill="white"/>
    </>;
    case 'cup': return <>
      <Path d="M53 49H41Q41 66 57 66M75 49H87Q87 66 71 66" stroke="#FFDD88" strokeWidth="4.3" fill="none" strokeLinejoin="round"/>
      <Path d="M49 44H79Q79 67 67 71V77L76 80V84H52V80L61 77V71Q49 67 49 44Z" fill={gold} stroke="#FFF4C7" strokeWidth="1.4"/>
      <Path d="M53 48Q54 62 60 65L58 48Z" fill="#FFFEF6"/><Path d="M64 51L69 56L64 62L59 56Z" fill={shadow}/>
    </>;
    case 'crown': return <>
      <Path d="M40 48L54 58L64 39L74 58L88 48L81 74H47Z" fill={gold} stroke="#FFFAC8" strokeWidth="2"/>
      <Path d="M47 78H81V82H47Z" fill="#FFF2B0"/><Path d="M46 57L55 64L61 70H50ZM82 57L73 64L67 70H78Z" fill={shadow}/>
      <Path d="M64 51L70 62L64 71L58 62Z" fill="#AC1643" stroke="#FFF6C3" strokeWidth="1.6"/><Path d="M64 53L68 62L60 62Z" fill="#FFEBE3"/>
      {[40,64,88].map(x => <Circle key={x} cx={x} cy={x===64?39:47} r={3.5} fill="#FFF6C3"/>)}
    </>;
    case 'flame': return <>
      <Path d="M61 36Q77 46 72 59Q79 56 79 48C96 78 71 91 56 84Q39 77 48 53Q49 60 55 61Q65 54 61 36Z" fill={gold} stroke="#FFFAC8" strokeWidth="2"/>
      <Path d="M65 55Q68 65 75 69Q77 81 64 83Q52 81 55 71Q61 71 65 55Z" fill={shadow}/><Path d="M64 66Q74 76 64 82Q56 77 64 66Z" fill="#FFFBCD"/>
    </>;
    case 'moon': return <>
      <Path d="M70 40A23 23 0 1 0 86 69Q70 76 62 62Q57 49 70 40Z" fill={gold} stroke="#FFF9DF" strokeWidth="1.6"/>
      <Path d="M78 40Q79 51 89 53Q79 55 78 66Q76 55 66 53Q76 51 78 40Z" fill={tint} stroke="white"/>
    </>;
    case 'star': return <>
      <Path d="M64 38L71 54L90 56L76 68L80 86L64 76L48 86L52 68L38 56L57 54Z" fill={gold} stroke="#FFF6B7" strokeWidth="1.8" strokeLinejoin="round"/>
      <Path d="M64 38L64 63L57 54ZM90 56L64 63L71 54ZM80 86L64 63L76 68ZM48 86L64 63L64 76ZM38 56L64 63L52 68Z" fill="#FFF9D1"/>
    </>;
  }
}

function Medal({ artworkKey, name, size }: Required<Pick<BadgeProps, 'size'|'artworkKey'>> & { name?: string }) {
  const id = 'crest' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const kind = motif(artworkKey, name);
  const [light, tint, shadow] = palettes[kind];
  const level = levelKey.exec(artworkKey)?.[2];
  const gold = `url(#${id}gold)`, gem = `url(#${id}gem)`;
  const wings = kind === 'cup' || kind === 'crown' || Number(level) >= 70;
  return <View style={{ width:size, height:size }} accessible={false}>
    <Svg width={size} height={size} viewBox="0 0 128 128" accessible={false}>
      <Defs>
        <LinearGradient id={id+'gold'} x1="25%" x2="72%" y1="0%" y2="100%">
          {['#FFF8CD','#F7B054','#FFE8A2','#FFFDE2','#BF5E23','#FFCE65','#FFEDB0'].map((c,i) => <Stop key={i} offset={i/6} stopColor={c}/>)}
        </LinearGradient>
        <RadialGradient id={id+'gem'} cx="45%" cy="28%" r="80%">
          <Stop offset="0" stopColor={light}/><Stop offset=".32" stopColor={tint}/><Stop offset=".89" stopColor={shadow}/><Stop offset="1" stopColor="#180D35"/>
        </RadialGradient>
      </Defs>
      {[0,1].map(side => <G key={side} transform={side?'translate(128 0) scale(-1 1)':undefined}>
        <Path d="M34 79L18 112L36 107L44 121L64 90Z" fill={tint} stroke={shadow} strokeWidth="2"/>
        <Path d="M20 110L40 95L44 118L50 90Z" fill={shadow}/><Path d="M29 108L39 91" stroke={light} strokeWidth="2"/>
        {wings ? <>
          <Path d="M42 54L3 24Q4 47 17 58L7 56Q10 70 23 75L15 76Q25 89 42 88Z" fill={gold} stroke="#8E471C" strokeWidth="1.5"/>
          <Path d="M9 35L32 54L34 67Q14 53 9 35M14 61L32 70L32 76Q22 73 14 61" fill={light}/>
        </> : <>
          <Path d="M39 79L16 83L7 56L28 50L20 26L45 40Z" fill={gem} stroke={gold} strokeWidth="2"/>
          <Path d="M7 56L29 69L16 83L21 66ZM20 26L39 47L28 50Z" fill={light}/>
        </>}
      </G>)}
      <Path d="M64 12L96 26L109 55L102 84L83 101L64 115L45 101L26 84L19 55L32 26Z" fill={gold} stroke="#703115" strokeWidth="2"/>
      <Circle cx="64" cy="61" r="40" fill={shadow} stroke="#FFF2B8" strokeWidth="2"/>
      <Circle cx="64" cy="61" r="36" fill={gem} stroke={gold} strokeWidth="2.5"/>
      <Path d="M31 57Q42 22 75 29L54 48ZM92 78L79 75L59 94Z" fill={light} opacity=".3"/>
      <Circle cx="64" cy="61" r="28" fill={shadow} opacity=".65"/>
      <Path d="M64 4L79 18L64 32L49 18Z" fill={gold} stroke="#994B22" strokeWidth="1.5"/>
      <Path d="M64 9L73 18L64 27L55 18Z" fill={tint}/><Path d="M64 9L64 18H55Z" fill="white"/><Path d="M73 18L64 27L64 18Z" fill={shadow}/>
      <Cameo kind={kind} gold={gold} tint={light} shadow={shadow}/>
      {level && size >= 44 ? <>
        <Path d="M34 87Q64 94 94 87L90 108Q65 118 38 108Z" fill={gold} stroke="#85441A" strokeWidth="1.5"/>
        <Path d="M38 91Q64 98 90 91L87 106Q64 114 41 106Z" fill={shadow}/>
      </> : <Path d="M64 92L76 103L64 120L52 103Z" fill={gem} stroke={gold} strokeWidth="3"/>}
      <Path d="M90 13Q91 24 101 25Q91 26 90 37Q89 26 79 25Q89 24 90 13ZM29 68Q30 76 37 77Q30 78 29 86Q28 78 21 77Q28 76 29 68Z" fill="white"/>
    </Svg>
    {level && size >= 44 ? <Text allowFontScaling={false} style={{ position:'absolute', top:size*.727, width:size, textAlign:'center', fontSize:size*.123, lineHeight:size*.145, color:'#FFF7D8', fontWeight:'900', includeFontPadding:false }}>{level}</Text> : null}
  </View>;
}

function Reveal({ size, children }: { size: number; children: React.ReactNode }) {
  const progress = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let active = true;
    const finish = () => {
      active = false;
      progress.stopAnimation();
      progress.setValue(1);
    };
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', reduced => { if (reduced) finish(); });
    const state = AppState.addEventListener('change', next => { if (next !== 'active') finish(); });
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!active || reduced || AppState.currentState !== 'active') return;
      progress.setValue(0);
      Animated.timing(progress, { toValue:1, duration:1100, useNativeDriver:true, isInteraction:false }).start();
    }).catch(() => undefined);
    return () => { finish(); motion.remove(); state.remove(); };
  }, [progress]);
  return <Animated.View style={{ width:size,height:size,transform:[{ scale:progress.interpolate({inputRange:[0,.27,.54,1],outputRange:[.83,1.05,1,1]}) }] }}>
    {children}
    <Animated.View pointerEvents="none" style={{position:'absolute',top:size*.14,left:0, opacity:progress.interpolate({inputRange:[0,.22,.55,.72,1],outputRange:[0,0,1,.75,0]}), transform:[{translateX:progress.interpolate({inputRange:[0,1],outputRange:[0,size*.75]})},{rotate:progress.interpolate({inputRange:[0,1],outputRange:['-45deg','135deg']})}]}}>
      <Svg width={size*.32} height={size*.32} viewBox="0 0 40 40"><Circle cx="20" cy="20" r="10" fill="#fff5c3" opacity=".3"/><Path d="M20 0Q21 19 40 20Q21 21 20 40Q19 21 0 20Q19 19 20 0" fill="#fff"/></Svg>
    </Animated.View>
  </Animated.View>;
}

// Only detail views ask for animation. No clocks are started while scrolling the catalog.
export const BadgeCrest = memo(function BadgeCrest({ artworkKey, name, size = 84, reveal = false }: BadgeProps) {
  if (artworkKey === 'verified' && name === 'Verified') return <VerificationBadge size={size} decorative />;
  const award = gifterAward(artworkKey);
  if (award) return <GifterMedal tier={award} size={size} play={reveal ? "loop" : "still"} />;
  const medal = <Medal artworkKey={artworkKey} name={name} size={size}/>;
  return reveal ? <Reveal key={artworkKey} size={size}>{medal}</Reveal> : medal;
});

export function BadgeExplanation({ artworkKey, name, description }: { artworkKey: string; name: string; description?: string | null }) {
  return <Text style={{ color:'#D5E0E2', fontSize:14, lineHeight:21, textAlign:'center' }}>
    {description || badgeMeaning(artworkKey, name)}
  </Text>;
}
