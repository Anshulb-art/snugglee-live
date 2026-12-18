import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import { entranceDurationMs } from './entrancePlayback';
import { requiredVehicleArtwork, VehicleEntranceScene } from './VehicleEntranceScene';
import { VEHICLE_ART } from './vehicleEntranceTextures';
import { vehicleEntranceClip, vehicleStageSize, type CinematicEntranceVariant } from './vehicleEntranceMotion';

export type VehicleEntranceProps = {
  variant: CinematicEntranceVariant;
  compact?: boolean;
  loop?: boolean;
  onStart?: () => void;
  onComplete?: () => void;
  onError?: (message: string) => void;
};

/** Uses the same one-pass native clock as the motorcycle player. Only local
 * compositing layers receive animation values; the room never renders frames. */
export const VehicleEntrance = memo(function VehicleEntrance({
  variant, compact = false, loop = compact, onStart, onComplete, onError,
}: VehicleEntranceProps) {
  const duration = entranceDurationMs(variant);
  const clip = vehicleEntranceClip(variant);
  const poster = VEHICLE_ART[clip.shots[clip.poster].art];
  const required = useMemo(() => requiredVehicleArtwork(clip), [clip]);
  // The actual stage can be a narrow ribbon. Avoid creating a window-sized
  // animation graph only to tear it down as soon as the first layout arrives.
  const [bounds, setBounds] = useState<{ width: number; height: number } | null>(null);
  const stage = useMemo(() => bounds && vehicleStageSize(bounds.width, bounds.height, compact, variant),
    [bounds, compact, variant]);
  const [phase] = useState(() => new Animated.Value(0));
  const [reduced, setReduced] = useState<boolean | null>(null);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [motionReady, setMotionReady] = useState(false);
  const [posterReady, setPosterReady] = useState(false);
  const [terminal, setTerminal] = useState(false);
  const loaded = useRef(new Set<ImageSourcePropType>());
  const startedAt = useRef<number | null>(null);
  const ended = useRef(false), reported = useRef(false);
  const handlers = useRef({ onStart, onComplete, onError });
  handlers.current = { onStart, onComplete, onError };

  const complete = useCallback((error?: string) => {
    if (ended.current) return;
    ended.current = true;
    setTerminal(true);
    if (error) handlers.current.onError?.(error);
    handlers.current.onComplete?.();
  }, []);
  const artError = useCallback(() => complete('Entrance artwork did not load. Please retry the preview.'), [complete]);
  const onReady = useCallback((source: ImageSourcePropType) => {
    if (ended.current || loaded.current.has(source)) return;
    loaded.current.add(source);
    if (source === poster) setPosterReady(true);
    if (required.every(image => loaded.current.has(image))) setMotionReady(true);
  }, [poster, required]);

  useEffect(() => {
    let mounted = true, changed = false;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted && !changed) setReduced(value); })
      .catch(() => { if (mounted && !changed) setReduced(true); });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', value => { changed = true; setReduced(value); });
    const app = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => { mounted = false; motion?.remove(); app?.remove(); };
  }, []);
  const ready = reduced !== null && (reduced ? posterReady : motionReady);
  useEffect(() => {
    if (ready || terminal || !active) return;
    const timeout = setTimeout(artError, 8000);
    return () => clearTimeout(timeout);
  }, [ready, terminal, active, artError]);

  useEffect(() => {
    if (ended.current) return;
    if (!active) { if (!loop) complete(); return; }
    if (!ready) return;
    if (!reported.current) { reported.current = true; handlers.current.onStart?.(); }
    const now = Date.now();
    if (startedAt.current === null || loop) startedAt.current = now;
    const elapsed = Math.max(0, now - startedAt.current);
    const remaining = loop ? duration : duration - elapsed;
    if (!loop && remaining <= 0) { complete(); return; }
    if (reduced) {
      const timer = loop ? undefined : setTimeout(complete, remaining);
      return () => { if (timer) clearTimeout(timer); };
    }
    phase.setValue(loop ? 0 : elapsed / duration);
    const pass = Animated.timing(phase, { toValue: 1, duration: remaining, easing: Easing.linear,
      useNativeDriver: true, isInteraction: false });
    const playback = loop ? Animated.loop(pass) : pass;
    let running = true;
    playback.start(({ finished }) => { if (running && finished && !loop) complete(); });
    const timeout = loop ? undefined : setTimeout(() => { if (running) complete(); }, remaining + 320);
    return () => { running = false; playback.stop(); if (timeout) clearTimeout(timeout); };
  }, [active, ready, reduced, loop, duration, phase, complete]);

  if (terminal) return null;
  const visible = ready && active;
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={compact ? styles.preview : styles.overlay} onLayout={({ nativeEvent }) => {
      const { width, height } = nativeEvent.layout;
      if (width > 0 && height > 0) setBounds(previous => previous?.width === width && previous.height === height ? previous : { width, height });
    }}>
    {stage && reduced !== null && (reduced
      ? <Image testID="vehicle-entrance-still" source={poster} fadeDuration={0} resizeMode="contain"
          style={{ position: 'absolute', top: stage.top, left: (stage.width - stage.size) / 2,
            width: stage.size, height: stage.size / 2, opacity: visible ? 1 : 0 }}
          onLoad={() => onReady(poster)} onError={artError}/>
      : <VehicleEntranceScene {...{ variant, phase, clip, stage, onReady, visible, compact }} onError={artError}/>)}
  </View>;
});

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  preview: { width: '100%', height: 170, overflow: 'hidden' },
});
