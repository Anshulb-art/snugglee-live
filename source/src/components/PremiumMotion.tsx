import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Crown } from 'lucide-react-native';
import { AnimatedEntranceSequence, SequenceEntranceVariant } from './AnimatedEntranceSequence';
import { safeRNChild } from './SafeRNChild';
export { AnimatedSeatFrame, resolveFrameVariant } from './AvatarFrame';
export type { FrameVariant } from './AvatarFrame';
const reactionKinds: Record<string, {
    kind: string;
    label: string;
}> = { '❤️': { kind: 'hearts', label: 'Heart shower' }, '😂': { kind: 'laugh', label: 'Laugh burst' }, '🔥': { kind: 'fire', label: 'Fire aura' }, '👏': { kind: 'clap', label: 'Applause wave' }, '✨': { kind: 'spark', label: 'Sparkle orbit' }, '🎉': { kind: 'party', label: 'Party pop' }, '🥰': { kind: 'love', label: 'Love halo' }, '😎': { kind: 'cool', label: 'Cool spotlight' }, '🐼': { kind: 'panda', label: 'Panda pop' }, '👑': { kind: 'crown', label: 'Royal crown' }, '🚀': { kind: 'rocket', label: 'Rocket trail' }, '⚡': { kind: 'electric', label: 'Electric pulse' }, '💎': { kind: 'diamond', label: 'Diamond rain' }, '🌹': { kind: 'rose', label: 'Rose bloom' }, '🦋': { kind: 'butterfly', label: 'Butterfly trail' }, '🌙': { kind: 'moon', label: 'Moon aura' } };
export const MIC_REACTIONS = Object.keys(reactionKinds);
export const micReactionLabel = (emoji: string) => reactionKinds[emoji]?.label ?? 'Mic effect';
export function MicReactionEffect({ emoji }: {
    emoji: string;
}) { const rise = useRef(new Animated.Value(0)).current; useEffect(() => { rise.setValue(0); Animated.timing(rise, { toValue: 1, duration: 1900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [emoji, rise]); const y = rise.interpolate({ inputRange: [0, 1], outputRange: [14, -32] }); const scale = rise.interpolate({ inputRange: [0, .3, .72, 1], outputRange: [.5, 1.25, 1.05, .92] }); const opacity = rise.interpolate({ inputRange: [0, .08, .82, 1], outputRange: [0, 1, 1, 0] }); const k = reactionKinds[emoji]?.kind; const cluster = useMemo(() => { if (k === 'hearts' || k === 'love')
    return ['💗', '❤️', '💖', '💕', '💘']; if (k === 'fire')
    return ['✨', '🔥', '🔥', '🔥', '✨']; if (k === 'party')
    return ['🎊', '✨', '🎉', '✨', '🎊']; if (k === 'spark')
    return ['✦', '✨', '✧', '✨', '✦']; if (k === 'clap')
    return ['👏', '〰️', '👏', '〰️', '👏']; if (k === 'rocket')
    return ['✨', '💫', '🚀', '💫', '✨']; if (k === 'electric')
    return ['⚡', '✦', '⚡', '✦', '⚡']; if (k === 'crown')
    return ['✨', '👑', '💛', '👑', '✨']; if (k === 'panda')
    return ['💜', '✨', '🐼', '✨', '💜']; if (k === 'laugh')
    return ['💧', '😂', '😂', '😂', '💧']; if (k === 'diamond')
    return ['💎', '✦', '💎', '✦', '💎']; if (k === 'rose')
    return ['🌹', '✨', '🌹', '✨', '🌹']; if (k === 'butterfly')
    return ['🦋', '✨', '🦋', '✨', '🦋']; if (k === 'moon')
    return ['✨', '🌙', '⭐', '🌙', '✨']; return ['✨', emoji, emoji, emoji, '✨']; }, [emoji, k]); return <Animated.View pointerEvents="none" style={[styles.reactionFx, { opacity, transform: [{ translateY: y }, { scale }] }]}><View style={styles.reactionGlow}/>{safeRNChild(cluster.map((x, i) => <Text key={`${x}-${i}`} style={i === 2 ? styles.mainFx : styles.sideFx}>{x}</Text>))}</Animated.View>; }
export type EntranceVariant = SequenceEntranceVariant;
export function EntranceEffectPreview({ variant = 'hypercar', compact = false, onStart, onComplete, onError }: {
    variant?: EntranceVariant;
    compact?: boolean;
    onStart?: () => void;
    onComplete?: () => void;
    onError?: (message: string) => void;
}) {
    return <AnimatedEntranceSequence variant={variant} cinematic={!compact} compact={compact} loop={compact} onStart={onStart} onComplete={onComplete} onError={onError}/>;
}
const styles = StyleSheet.create({ baseRing: { position: 'absolute', alignItems: 'center', justifyContent: 'center', padding: 2 }, baseCut: { backgroundColor: '#11141C' }, speakerRing: { position: 'absolute', overflow: 'hidden', alignItems: 'center', justifyContent: 'center', shadowColor: '#7EF4E0', shadowOpacity: .9, shadowRadius: 15, elevation: 10 }, speakerCut: { position: 'absolute', backgroundColor: 'rgba(9,12,18,.94)' }, speakerSpark: { position: 'absolute', width: 8, height: 8, borderRadius: 4, marginLeft: -4, shadowColor: '#fff', shadowOpacity: 1, shadowRadius: 6 }, crown: { position: 'absolute', top: -4, zIndex: 5 }, reactionFx: { position: 'absolute', top: -56, left: -48, right: -48, height: 82, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 1, zIndex: 9 }, reactionGlow: { position: 'absolute', width: 92, height: 48, borderRadius: 30, backgroundColor: 'rgba(185,128,255,.18)' }, mainFx: { fontSize: 31 }, sideFx: { fontSize: 17 }, entranceBox: { height: 172, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,.14)' }, portal: { position: 'absolute', width: 190, height: 190, borderRadius: 95, borderWidth: 4, backgroundColor: 'rgba(255,255,255,.025)' }, sweep: { position: 'absolute', width: 210, height: 18, borderRadius: 12, shadowColor: '#fff', shadowOpacity: .7, shadowRadius: 16 }, entranceCore: { alignItems: 'center', gap: 6, zIndex: 3 }, entranceBadge: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,.7)' }, entranceTitle: { color: '#fff', fontSize: 18, fontWeight: '900', letterSpacing: 1.4, textShadowColor: 'rgba(0,0,0,.55)', textShadowRadius: 8 }, entranceSub: { color: 'rgba(255,255,255,.72)', fontSize: 8.5, fontWeight: '700' }, particle: { position: 'absolute', bottom: 18, width: 7, height: 7, borderRadius: 4 } });
