import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { entranceDurationMs, fitEntranceArtwork, entranceTravel } from './entrancePlayback';
import { EntranceAtmosphere } from './EntranceAtmosphere';

export type MotorcycleVariant = 'motorcycle' | 'blazing_motorcycle';
export const MOTORCYCLE_ART = {
  motorcycle: require('../../assets/entrances/motorcycles/motorcycle-v1.png'),
  blazing_motorcycle: require('../../assets/entrances/motorcycles/blazing-motorcycle-v1.png'),
};
const embers = [0, 1, 2, 3, 4, 5];

/** One pass of native motion; no frame-by-frame React updates or unbounded emitter. */
export const MotorcycleEntrance = memo(function MotorcycleEntrance({ variant, compact = false, loop = compact, onStart, onComplete, onError }: {
  variant: MotorcycleVariant; compact?: boolean; loop?: boolean;
  onStart?: () => void; onComplete?: () => void; onError?: (message: string) => void;
}) {
  const duration = entranceDurationMs(variant);
  const { width: viewportWidth } = useWindowDimensions();
  const [bounds, setBounds] = useState({width:compact ? 190 : viewportWidth,height:compact ? 170 : 230});
  const width = bounds.width;
  const [loaded, setLoaded] = useState(false);
  const [aspect, setAspect] = useState(variant === 'blazing_motorcycle' ? 2 : 1.5);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const startedAt = useRef<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const done = useRef(false);
  const reportedStart = useRef(false);
  const handlers = useRef({ onStart, onComplete, onError });
  handlers.current = { onStart, onComplete, onError };
  const complete = useCallback((error?: string) => {
    if (done.current) return;
    done.current = true;
    progress.setValue(0);
    if (error) handlers.current.onError?.(error);
    handlers.current.onComplete?.();
  }, [progress]);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (alive) setReducedMotion(value); }).catch(() => { if (alive) setReducedMotion(true); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    const app = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => { alive = false; subscription.remove(); app.remove(); };
  }, []);
  useEffect(() => {
    if (loaded || done.current) return;
    const timer = setTimeout(() => complete('Motorcycle artwork could not load. Please retry the preview.'), 8000);
    return () => clearTimeout(timer);
  }, [loaded, complete]);
  useEffect(() => {
    if (!loaded || reducedMotion === null || done.current) return;
    if (!active) { if (!loop) complete(); return; }
    if (!reportedStart.current) { reportedStart.current = true; handlers.current.onStart?.(); }
    if (startedAt.current === null || loop) startedAt.current = Date.now();
    const elapsed = Math.max(0, Date.now() - startedAt.current);
    const remaining = loop ? duration : Math.max(0, duration - elapsed);
    if (!loop && remaining === 0) { complete(); return; }
    if (reducedMotion) {
      progress.setValue(.5);
      const timer = loop ? undefined : setTimeout(() => complete(), remaining);
      return () => { if (timer) clearTimeout(timer); };
    }
    progress.setValue(loop ? 0 : Math.min(1, elapsed / duration));
    const animation = Animated.timing(progress, { toValue: 1, duration: remaining, easing: Easing.linear, useNativeDriver: true, isInteraction: false });
    const playback = loop ? Animated.loop(animation) : animation;
    let alive = true;
    playback.start(({ finished }) => { if (alive && finished && !loop) complete(); });
    // A failed native completion must never hold the room's entrance queue forever.
    const watchdog = loop ? undefined : setTimeout(() => { if (alive) complete(); }, remaining + 350);
    return () => { alive = false; playback.stop(); if (watchdog) clearTimeout(watchdog); };
  }, [loaded, loop, reducedMotion, complete, progress, active, duration]);

  const blazing = variant === 'blazing_motorcycle';
  const fitted = fitEntranceArtwork(bounds.width,bounds.height,aspect,compact);
  const size = fitted.width, height = fitted.height;
  const opacity = progress.interpolate({ inputRange: [0, .08, .88, 1], outputRange: [0, 1, 1, 0] });
  const travel = progress.interpolate(entranceTravel(width, compact));
  const rise = progress.interpolate({ inputRange: [0, .22, .78, 1], outputRange: [fitted.travelY, 0, 0, -fitted.travelY] });
  const scale = progress.interpolate({ inputRange: [0, .22, .78, 1], outputRange: [.94, 1, 1.018, .96] });
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={event => { const next = event.nativeEvent.layout; if (next.width > 0) setBounds(previous=>({width:next.width,height:next.height > 0?next.height:previous.height})); }} style={compact ? styles.preview : styles.overlay}>
    <EntranceAtmosphere phase={progress} variant={variant} visible={loaded && active && !done.current} reducedMotion={reducedMotion !== false}/>
    <Animated.View style={{ width: size, height, opacity: loaded ? opacity : 0, transform: reducedMotion ? [] : [{ translateX: travel }, { translateY: rise }, { scale }] }}>
      {!reducedMotion && blazing && embers.map(i => <Animated.View key={i} style={{ position: 'absolute', left: size * .12, top: height * (.45 + (i % 3) * .07), width: 3 + (i % 2), height: 2, borderRadius: 3, backgroundColor: i % 2 ? '#F8D498' : '#EB9D51', opacity: progress.interpolate({ inputRange: [0, .13 + i * .03, .48 + i * .04, .83, 1], outputRange: [0, 0, .7, 0, 0] }), transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [size * .05, -size * (.28 + i * .035)] }) }, { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, (i % 2 ? -1 : 1) * (10 + i * 5)] }) }] }}/>) }
      <Image source={MOTORCYCLE_ART[variant]} resizeMode="contain" fadeDuration={0} style={StyleSheet.absoluteFill} onLoad={event => { if (done.current) return; const source = event?.nativeEvent?.source; if (source?.width > 0 && source?.height > 0) setAspect(source.width / source.height); setLoaded(true); }} onError={() => complete('Motorcycle artwork could not load. Please retry the preview.')}/>
    </Animated.View>
  </View>;
});
const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  preview: { width: '100%', height: 170, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
