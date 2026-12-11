import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Crown, Gem, Shield, Sparkles, Star } from 'lucide-react-native';
import { safeRNChild } from './SafeRNChild';

const vipPalettes: Array<[string, string, string]> = [
  ['#9AA7B8', '#596675', '#E9F0F8'],
  ['#80C5D7', '#356B85', '#D8F8FF'],
  ['#75A7FF', '#4F5CD6', '#DCE8FF'],
  ['#9A84FF', '#5C3FB7', '#EAE1FF'],
  ['#C284FF', '#7E3EB6', '#F4DFFF'],
  ['#E6B96C', '#8B5927', '#FFF1C9'],
  ['#F0B36D', '#9E442F', '#FFF0D1'],
  ['#FFE39A', '#A96B1E', '#FFF9DB'],
];
const aristocracyPalettes: Array<[string, string, string]> = [
  ['#B79D8D', '#604E45', '#F0DED3'],
  ['#C4A58A', '#725542', '#F7E2CB'],
  ['#D1A075', '#814E2D', '#FFE0C1'],
  ['#CB8C77', '#7F3D37', '#FFD7CA'],
  ['#D7908D', '#7A3340', '#FFE0E0'],
  ['#DBA080', '#813B27', '#FFE2C9'],
  ['#E6B578', '#8D5423', '#FFF0C2'],
  ['#F1D28C', '#96641D', '#FFF7D8'],
];

export function PrestigeIdentityCard({
  kind,
  tier,
  title,
  subtitle,
  points,
  nextRequirement,
  frame,
  entrance,
  mic,
  bonus,
}: {
  kind: 'vip' | 'aristocracy';
  tier: number;
  title: string;
  subtitle: string;
  points: number;
  nextRequirement?: number | null;
  frame?: string | null;
  entrance?: string | null;
  mic?: string | null;
  bonus?: string | null;
}) {
  const safeTier = Math.max(1, Math.min(8, Number(tier || 1)));
  const palette = (kind === 'vip' ? vipPalettes : aristocracyPalettes)[safeTier - 1];
  const shimmer = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.loop(Animated.sequence([
      Animated.timing(shimmer, { toValue: 1, duration: 2500, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.delay(900),
      Animated.timing(shimmer, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]));
    anim.start();
    return () => anim.stop();
  }, [shimmer]);
  const shineX = shimmer.interpolate({ inputRange: [0, 1], outputRange: [-280, 420] });
  const progress = nextRequirement && nextRequirement > 0 ? Math.max(0, Math.min(1, points / nextRequirement)) : 1;
  const unlocks = useMemo(() => [
    ['FRAME', frame || (safeTier >= 3 ? 'Premium frame' : 'Standard')],
    ['ENTRANCE', entrance || (safeTier >= 4 ? 'Tier entrance' : 'Higher tier')],
    [kind === 'vip' ? 'BONUS' : 'MIC', kind === 'vip' ? (bonus || 'Tier benefit') : (mic || 'Higher tier')],
  ], [bonus, entrance, frame, kind, mic, safeTier]);

  return (
    <View style={[s.shell, { borderColor: `${palette[0]}66` }]}>
      <LinearGradient colors={['#07080C', palette[1], '#07080C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill}/>
      <View style={[s.aura, { backgroundColor: `${palette[0]}18` }]}/>
      <View style={s.topRail}><Text style={[s.topRailText, { color: palette[0] }]}>{kind === 'vip' ? 'SNUGGLEE VIP PRIVILEGE' : 'SNUGGLEE ARISTOCRACY'}</Text><View style={[s.liveDot, { backgroundColor: palette[0] }]}/></View>
      <View style={s.mainRow}>
        <View style={[s.medallionOuter, { borderColor: `${palette[0]}99` }]}>
          <LinearGradient colors={[palette[2], palette[0], palette[1]]} style={s.medallion}>
            {safeRNChild(kind === 'vip' ? <Crown size={30} color="#17130B" fill="#17130B"/> : <Shield size={30} color="#1B100B" fill="#1B100B"/>)}
          </LinearGradient>
          <View style={[s.levelTab, { backgroundColor: palette[0] }]}><Text style={s.levelTabText}>{safeTier}</Text></View>
        </View>
        <View style={s.copy}>
          <Text style={[s.tierLabel, { color: palette[0] }]}>TIER {safeTier.toString().padStart(2, '0')}</Text>
          <Text style={s.title}>{title}</Text>
          <Text style={s.subtitle} numberOfLines={2}>{subtitle}</Text>
          <View style={s.statusRow}><Sparkles size={12} color={palette[2]}/><Text style={s.statusText}>{points.toLocaleString()} LIFETIME POINTS</Text></View>
        </View>
      </View>
      <View style={s.progressTrack}><LinearGradient colors={[palette[1], palette[0], palette[2]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.progress, { width: `${Math.round(progress * 100)}%` }]}/></View>
      <View style={s.unlockRow}>{safeRNChild(unlocks.map(([label, value], index) => <View key={label} style={s.unlock}><View style={s.unlockHead}>{safeRNChild(index === 0 ? <Gem size={11} color={palette[0]}/> : index === 1 ? <Star size={11} color={palette[0]}/> : <Sparkles size={11} color={palette[0]}/>) }<Text style={s.unlockLabel}>{label}</Text></View><Text style={s.unlockValue} numberOfLines={2}>{String(value).replaceAll('_', ' ')}</Text></View>))}</View>
      <Animated.View pointerEvents="none" style={[s.shimmer, { transform: [{ translateX: shineX }, { rotate: '16deg' }] }]}><LinearGradient colors={['transparent', 'rgba(255,255,255,0.22)', 'transparent']} style={StyleSheet.absoluteFill}/></Animated.View>
      <View style={[s.corner, s.cornerTL, { borderColor: palette[0] }]}/><View style={[s.corner, s.cornerBR, { borderColor: palette[0] }]}/>
    </View>
  );
}

const s = StyleSheet.create({
  shell: { minHeight: 270, borderRadius: 28, overflow: 'hidden', borderWidth: 1, padding: 17, backgroundColor: '#090A0E' },
  aura: { position: 'absolute', width: 220, height: 220, borderRadius: 110, top: -92, right: -42, transform: [{ scaleX: 1.35 }] },
  topRail: { height: 25, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topRailText: { fontSize: 6.5, fontWeight: '900', letterSpacing: 1.8 },
  liveDot: { width: 6, height: 6, borderRadius: 3, shadowColor: '#fff', shadowOpacity: 0.9, shadowRadius: 8 },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: 15, marginTop: 8 },
  medallionOuter: { width: 88, height: 88, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.28)' },
  medallion: { width: 70, height: 70, borderRadius: 23, alignItems: 'center', justifyContent: 'center', shadowColor: '#fff', shadowOpacity: 0.25, shadowRadius: 13 },
  levelTab: { position: 'absolute', right: -7, bottom: 5, minWidth: 27, height: 22, borderRadius: 11, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' },
  levelTabText: { color: '#111', fontSize: 8, fontWeight: '900' },
  copy: { flex: 1 },
  tierLabel: { fontSize: 7.5, fontWeight: '900', letterSpacing: 1.7 },
  title: { color: '#fff', fontSize: 24, fontWeight: '900', letterSpacing: 0.2, marginTop: 4 },
  subtitle: { color: 'rgba(255,255,255,0.62)', fontSize: 9, lineHeight: 14, marginTop: 5, fontWeight: '600' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 9 },
  statusText: { color: 'rgba(255,255,255,0.72)', fontSize: 6.5, fontWeight: '900', letterSpacing: 0.8 },
  progressTrack: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginTop: 18 },
  progress: { height: '100%', borderRadius: 3 },
  unlockRow: { flexDirection: 'row', gap: 7, marginTop: 14 },
  unlock: { flex: 1, minHeight: 67, borderRadius: 15, padding: 9, backgroundColor: 'rgba(255,255,255,0.055)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  unlockHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  unlockLabel: { color: 'rgba(255,255,255,0.45)', fontSize: 5.8, fontWeight: '900', letterSpacing: 1 },
  unlockValue: { color: '#fff', fontSize: 8.2, fontWeight: '800', lineHeight: 11.5, marginTop: 7, textTransform: 'capitalize' },
  shimmer: { position: 'absolute', top: -70, bottom: -70, width: 80 },
  corner: { position: 'absolute', width: 24, height: 24, borderWidth: 0 },
  cornerTL: { top: 8, left: 8, borderTopWidth: 1, borderLeftWidth: 1, borderTopLeftRadius: 7 },
  cornerBR: { bottom: 8, right: 8, borderBottomWidth: 1, borderRightWidth: 1, borderBottomRightRadius: 7 },
});
