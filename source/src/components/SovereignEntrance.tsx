import { useEffect,useRef,useState } from 'react';
import { AccessibilityInfo,Animated,AppState,Easing,StyleSheet,View,useWindowDimensions } from 'react-native';
import { ENTRANCE_DURATION_MS, fitEntranceArtwork } from './entrancePlayback';
import { SovereignCrest,sovereign } from './SovereignArtwork';
import { EntranceAtmosphere } from './EntranceAtmosphere';

/** A transparent native-driven entrance. Only its own art moves; the room stays still. */
export function SovereignEntrance({ compact = false, loop = compact, onStart, onComplete, onError }: {
  compact?: boolean; loop?: boolean; onStart?: () => void; onComplete?: () => void; onError?: (message: string) => void;
}) {
  const viewport = useWindowDimensions();
  const [bounds, setBounds] = useState({ width: compact ? 190 : viewport.width, height: compact ? 190 : Math.min(230, viewport.height) });
  const fitted = fitEntranceArtwork(bounds.width, bounds.height, 1, compact);
  const size = fitted.width * .96;
  const phase = useRef(new Animated.Value(0)).current;
  const callback = useRef({ onStart, onComplete, onError }); callback.current = { onStart, onComplete, onError };
  const ended = useRef(false), startedAt = useRef<number | null>(null);
  const reportedStart = useRef(false);
  const [loaded, setLoaded] = useState(false);
  const [reduced, setReduced] = useState<boolean | null>(null);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const finish = () => { if (!ended.current) { ended.current = true; phase.setValue(0); callback.current.onComplete?.(); } };
  const fail = () => { if (!ended.current) { callback.current.onError?.('Sovereign artwork could not load. Please reopen the preview.'); finish(); } };
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduced(value); }).catch(() => { if (mounted) setReduced(true); });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    const state = AppState.addEventListener('change', value => setActive(value === 'active'));
    return () => { mounted = false; motion.remove(); state.remove(); };
  }, []);
  useEffect(() => {
    if (loaded || ended.current) return;
    const timer = setTimeout(fail, 10000);
    return () => clearTimeout(timer);
  }, [loaded]);
  useEffect(() => {
    if (!loaded || reduced === null || ended.current) return;
    if (!active) { if (!loop) finish(); return; }
    if (!reportedStart.current) { reportedStart.current = true; callback.current.onStart?.(); }
    if (startedAt.current === null || loop) startedAt.current = Date.now();
    const elapsed = Math.max(0, Date.now() - startedAt.current);
    const remaining = loop ? ENTRANCE_DURATION_MS : Math.max(0, ENTRANCE_DURATION_MS - elapsed);
    if (!loop && remaining === 0) { finish(); return; }
    phase.setValue(reduced ? .5 : loop ? 0 : Math.min(1, elapsed / ENTRANCE_DURATION_MS));
    if (reduced) {
      const timer = !loop ? setTimeout(finish, remaining) : undefined;
      return () => { if (timer) clearTimeout(timer); };
    }
    const animation = Animated.timing(phase, { toValue: 1, duration: remaining,
      easing: Easing.linear, useNativeDriver: true, isInteraction: false });
    const playback = loop ? Animated.loop(animation) : animation;
    let mounted = true;
    playback.start(({ finished }) => { if (mounted && finished && !loop) finish(); });
    const watchdog = loop ? undefined : setTimeout(() => { if (mounted) finish(); }, remaining + 350);
    return () => { mounted = false; playback.stop(); if (watchdog) clearTimeout(watchdog); };
  }, [loaded, reduced, active, loop, phase]);
  const opacity = phase.interpolate({ inputRange: [0, .13, .82, 1], outputRange: [0, 1, 1, 0] });
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={event => { const next = event.nativeEvent.layout; if(next.width > 0) setBounds(previous=>({width:next.width,height:next.height > 0?next.height:previous.height})); }}
    style={compact ? s.compact : s.full}>
    <EntranceAtmosphere phase={phase} variant="sovereign_gate" visible={loaded && active && !ended.current} reducedMotion={reduced !== false}/>
    <Animated.View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', opacity }}>
      {reduced === false && Array.from({ length: 4 }, (_, i) => <Animated.View key={i} style={[s.particle, {
        left: size * (.12 + (i % 2) * .76), top: size * (.2 + Math.floor(i / 2) * .56),
        backgroundColor: i % 2 ? sovereign.amethyst : sovereign.ivory,
        opacity: phase.interpolate({ inputRange: [0, .2 + i * .04, .45 + i * .05, .8, 1], outputRange: [0, 0, .8, 0, 0] }),
        transform: [{ translateY: phase.interpolate({ inputRange: [0, 1], outputRange: [6 + i * 2, -8 - i * 2] }) }, { rotate: '45deg' }],
      }]}/>)}
      <Animated.View style={{ transform: reduced ? [] : [
        { translateY: phase.interpolate({ inputRange: [0, .22, .78, 1], outputRange: [fitted.travelY, 0, 0, -fitted.travelY] }) },
        { scale: phase.interpolate({ inputRange: [0, .22, .78, 1], outputRange: [.94, 1, 1.018, 1.025] }) },
      ] }}><SovereignCrest size={size * .91} onLoad={() => setLoaded(true)} onError={fail}/></Animated.View>
    </Animated.View>
  </View>;
}
const s = StyleSheet.create({
  full: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  compact: { width: '100%', height: 190, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  particle: { position: 'absolute', width: 4, height: 4, borderRadius: 1 },
});
