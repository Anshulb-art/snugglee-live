import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { NobilityCrest } from '../components/NobilityArt';
import type { NobilityRank } from '../components/nobilityRanks';

export function NobilityArrival({ tier, rank, name }: { tier: number; rank: NobilityRank; name: string }) {
  const { width } = useWindowDimensions();
  const phase = useRef(new Animated.Value(0)).current;
  const [reducedMotion, setReducedMotion] = useState(true);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReducedMotion(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    phase.setValue(0);
    const timing = Animated.timing(phase, {
      toValue: 1, duration: 2000, useNativeDriver: true, easing: Easing.linear, isInteraction: false,
    });
    timing.start();
    return () => { mounted = false; subscription.remove(); timing.stop(); };
  }, [phase]);
  return <Animated.View
    testID="room-nobility-arrival"
    pointerEvents="none"
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
    style={[s.layer, {
      opacity: phase.interpolate({ inputRange: [0, .25, .75, 1], outputRange: [0, 1, 1, 0] }),
      transform: reducedMotion ? undefined : [{ translateX: phase.interpolate({
        inputRange: [0, .25, .75, 1], outputRange: [width, 0, 0, -width],
      }) }],
    }]}
  >
    <LinearGradient
      colors={[rank.dark, '#161321', '#15111CE8']}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
      style={[s.ribbon, { borderColor: rank.accent + '66' }]}
    >
      <NobilityCrest size={45} tier={tier}/>
      <View style={s.label}>
        <Text numberOfLines={1} style={[s.rank, { color: rank.accent }]}>{rank.name.toUpperCase()} · ARRIVAL</Text>
        <Text numberOfLines={1} style={[s.name, { color: rank.highlight }]}>{name}</Text>
      </View>
      <View style={[s.jewel, { backgroundColor: rank.accent }]}/>
    </LinearGradient>
  </Animated.View>;
}
const s = StyleSheet.create({
  layer: { position: 'absolute', top: 6, left: 16, right: 16, alignItems: 'center', zIndex: 5 },
  ribbon: {
    width: '100%', maxWidth: 332, flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderRadius: 16, paddingLeft: 5, paddingRight: 16, gap: 7,
  },
  label: { flex: 1, paddingVertical: 6 },
  rank: { fontSize: 9, fontWeight: '800', letterSpacing: 1.2 },
  name: { fontSize: 14, fontWeight: '700', marginTop: 2 },
  jewel: { width: 5, height: 5, transform: [{ rotate: '45deg' }] },
});
