import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Image, ImageSourcePropType, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SovereignEntrance } from './SovereignEntrance';
import { hasArrivalFilm, entranceDurationMs, atlasPreviewDurationMs, cinematicFrameAt, cinematicMotion, entranceFrameAt, fitEntranceArtwork, atlasFrameAspectRatio, entranceTravel, entranceContentRect, entranceContentAspectRatio, atlasCropLayout } from './entrancePlayback';
import { MotorcycleEntrance } from './MotorcycleEntrance';
import { EntranceAtmosphere, PalaceVignette } from './EntranceAtmosphere';
import { VehicleEntrance } from './VehicleEntrance';
import { vehicleEntranceClip, type CinematicEntranceVariant } from './vehicleEntranceMotion';
import { VEHICLE_ART } from './vehicleEntranceTextures';

export type SequenceEntranceVariant = CinematicEntranceVariant | 'blazing_motorcycle' | 'celestial_sovereign' | 'sovereign_gate' | 'infernal_rider' | 'thunder_hypercar' | 'dragon_rider' | 'private_jet' | 'hypercar' | 'royal_limo' | 'star_cruiser' | 'blossom_love' | 'storm_titan' | 'shadow_reaper' | 'heavenly_pegasus' | 'galaxy_portal' | 'angelic_ascension' | 'kings_arrival' | 'phoenix_rebirth' | 'royal_yacht';

export type EntranceAsset =
  | { format: 'motorcycle'; variant: 'motorcycle' | 'blazing_motorcycle' }
  | { format: 'sovereign' }
  | { format: 'atlas'; source: ImageSourcePropType; columns: number; rows: number; frameCount: number; fps: number }
  | { format: 'frames'; frames: ImageSourcePropType[]; fps: number }
  | { format: 'cinematic'; variant: CinematicEntranceVariant; poster: ImageSourcePropType }
  | { format: 'svga'; uri: string }
  | { format: 'vap'; uri: string };

const cinematicVehicle = (variant: CinematicEntranceVariant): EntranceAsset => {
  const clip = vehicleEntranceClip(variant);
  return { format: 'cinematic', variant, poster: VEHICLE_ART[clip.shots[clip.poster].art] };
};

// Visual metadata only. Never store prices, access rights or equipped state here.
export const ENTRANCE_ASSETS: Record<SequenceEntranceVariant, EntranceAsset> = {
  motorcycle: cinematicVehicle('motorcycle'),
  blazing_motorcycle: { format: 'motorcycle', variant: 'blazing_motorcycle' },
  celestial_sovereign: { format: 'atlas', source: require('../../assets/entrances/atlases/celestial-sovereign-v1.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  sovereign_gate: { format: 'sovereign' },
  royal_yacht: { format: 'atlas', source: require('../../assets/entrances/atlases/royal_yacht-v6.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  blossom_love: { format: 'atlas', source: require('../../assets/entrances/atlases/blossom_love-v6.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  storm_titan: { format: 'atlas', source: require('../../assets/entrances/atlases/storm_titan-v6.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  shadow_reaper: { format: 'atlas', source: require('../../assets/entrances/atlases/shadow_reaper-v6.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  heavenly_pegasus: { format: 'atlas', source: require('../../assets/entrances/atlases/heavenly_pegasus-v6.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  galaxy_portal: { format: 'atlas', source: require('../../assets/entrances/atlases/galaxy_portal-v6.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  angelic_ascension: { format: 'atlas', source: require('../../assets/entrances/atlases/angelic_ascension-v6.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  kings_arrival: { format: 'atlas', source: require('../../assets/entrances/atlases/kings_arrival-v6.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  phoenix_rebirth: { format: 'atlas', source: require('../../assets/entrances/atlases/phoenix_rebirth-v6.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  infernal_rider: { format: 'atlas', source: require('../../assets/entrances/atlases/infernal-v2.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  private_jet: { format: 'atlas', source: require('../../assets/entrances/atlases/jet-v2.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  thunder_hypercar: { format: 'atlas', source: require('../../assets/entrances/atlases/thunder-v3.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  dragon_rider: { format: 'atlas', source: require('../../assets/entrances/atlases/dragon-v3.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  hypercar: { format: 'atlas', source: require('../../assets/entrances/atlases/hypercar-v3.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  royal_limo: { format: 'atlas', source: require('../../assets/entrances/atlases/limo-v3.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  star_cruiser: { format: 'atlas', source: require('../../assets/entrances/atlases/cruiser-v3.png'), columns: 4, rows: 4, frameCount: 16, fps: 24 },
  motor_trike: cinematicVehicle('motor_trike'),
  gilded_hypercar: cinematicVehicle('gilded_hypercar'),
  flight_supercar: cinematicVehicle('flight_supercar'),
  red_sports_car: cinematicVehicle('red_sports_car'),
  rosso_wings: cinematicVehicle('rosso_wings'),
  obsidian_supercar: cinematicVehicle('obsidian_supercar'),
  pearl_roadster: cinematicVehicle('pearl_roadster'),
  gold_convertible: cinematicVehicle('gold_convertible'),
  midnight_motorcycle: cinematicVehicle('midnight_motorcycle'),
};

export type NativeEntrancePlayerProps = {
  uri: string;
  compact: boolean;
  loop: boolean;
  durationMs: number;
  onStart?: () => void;
  onComplete?: () => void;
};
const nativePlayers: Partial<Record<'svga' | 'vap', React.ComponentType<NativeEntrancePlayerProps>>> = {};

/** Register a real native player at app startup, then change only ENTRANCE_ASSETS.
 * Native players own their playback and must preserve the transparent overlay.
 * Merely changing an extension does not create SVGA/VAP support.
 */
export function registerEntranceRenderer(format: 'svga' | 'vap', player: React.ComponentType<NativeEntrancePlayerProps>) {
  nativePlayers[format] = player;
}

export function AnimatedEntranceSequence({ variant, cinematic = false, compact = false, loop = compact, onStart, onComplete, onError }: {
  variant: SequenceEntranceVariant;
  cinematic?: boolean;
  compact?: boolean;
  loop?: boolean;
  onStart?: () => void;
  onComplete?: () => void;
  onError?: (message: string) => void;
}) {
  // Keep the room and replay on the same silent film. Compact catalog loops
  // keep their small assets and never instantiate the full-resolution sheets.
  if (cinematic && !compact && !loop && hasArrivalFilm(variant)) {
    const { ArrivalFilm } = require('./ArrivalFilm') as typeof import('./ArrivalFilm');
    const { films } = require('./arrivalFilmAssets') as typeof import('./arrivalFilmAssets');
    return <ArrivalFilm key={variant} sheets={films[variant]} durationMs={entranceDurationMs(variant)}
      onStart={onStart} onComplete={onComplete} onError={onError} />;
  }
  const asset = ENTRANCE_ASSETS[variant];
  if (asset.format === 'cinematic') return <VehicleEntrance key={variant} variant={asset.variant} {...{ compact, loop, onStart, onComplete, onError }}/>;
  if (asset.format === 'motorcycle') return <MotorcycleEntrance key={variant} variant={asset.variant} cinematic={cinematic} compact={compact} loop={loop} onStart={onStart} onComplete={onComplete} onError={onError}/>;
  if (asset.format === 'sovereign') return <SovereignEntrance compact={compact} loop={loop} onStart={onStart} onComplete={onComplete} onError={onError}/>;
  if (asset.format === 'svga' || asset.format === 'vap') {
    const Player = nativePlayers[asset.format];
    if (Player) return <View pointerEvents="none" style={compact ? styles.compact : styles.root}><Player uri={asset.uri} compact={compact} loop={loop} durationMs={entranceDurationMs(variant)} onStart={onStart} onComplete={onComplete}/></View>;
    return <MissingPlayer onComplete={onComplete} onError={onError}/>;
  }
  const airborne = ['private_jet', 'dragon_rider', 'star_cruiser', 'heavenly_pegasus', 'angelic_ascension', 'phoenix_rebirth'].includes(variant);
  const centered = ['celestial_sovereign', 'blossom_love', 'storm_titan', 'shadow_reaper', 'galaxy_portal', 'angelic_ascension', 'kings_arrival'].includes(variant);
  return <FramePlayer key={`${variant}-${asset.format}`} variant={variant} asset={asset} cinematic={cinematic} airborne={airborne} centered={centered} compact={compact} loop={loop} onStart={onStart} onComplete={onComplete} onError={onError}/>;
}

function MissingPlayer({ onComplete, onError }: { onComplete?: () => void; onError?: (message: string) => void }) {
  const handlers = useRef({ onComplete, onError }); handlers.current = { onComplete, onError };
  const completed = useRef(false);
  useEffect(() => {
    if (completed.current) return;
    completed.current = true;
    handlers.current.onError?.('This entrance needs an updated native player.');
    handlers.current.onComplete?.();
  }, []);
  return null;
}

function FramePlayer({ variant, asset, cinematic, airborne, centered, compact, loop, onStart, onComplete, onError }: {
  variant: SequenceEntranceVariant;
  asset: Extract<EntranceAsset, { format: 'atlas' | 'frames' }>;
  cinematic: boolean;
  airborne: boolean;
  centered: boolean;
  compact: boolean;
  loop: boolean;
  onStart?: () => void;
  onComplete?: () => void;
  onError?: (message: string) => void;
}) {
  const [reducedMotion, setReducedMotion] = useState<boolean | null>(null);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [index, setIndex] = useState(0);
  const viewport = useWindowDimensions();
  // Never mount a zero-size bitmap: Android may defer loading it indefinitely.
  const [bounds, setBounds] = useState({ width: compact ? 170 : viewport.width, height: compact ? 170 : Math.min(230, viewport.height) });
  const width = bounds.width;
  const resolvedSource = useMemo(() => asset.format === 'atlas' ? Image.resolveAssetSource?.(asset.source) : null, [asset]);
  const [frameAspect, setFrameAspect] = useState(asset.format === 'atlas' && resolvedSource
    ? atlasFrameAspectRatio(resolvedSource.width, resolvedSource.height, asset.columns, asset.rows) : 1);
  const [ready, setReady] = useState(false);
  const loaded = useRef(new Set<number>()), ended = useRef(false);
  const reportedStart = useRef(false);
  const startedAt = useRef<number | null>(null);
  const [phase] = useState(() => new Animated.Value(0));
  const callback = useRef({ onStart, onComplete, onError }); callback.current = { onStart, onComplete, onError };
  const complete = useCallback((message?: string) => {
    if (ended.current) return;
    ended.current = true;
    setReady(false);
    if (message) callback.current.onError?.(message);
    callback.current.onComplete?.();
  }, []);
  useEffect(() => {
    let mounted = true, changed = false;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted && !changed) setReducedMotion(value); }).catch(() => { if (mounted && !changed) setReducedMotion(true); });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', value => { changed = true; setReducedMotion(value); });
    const app = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => { mounted = false; motion.remove(); app.remove(); };
  }, []);
  useEffect(() => {
    if (ready || ended.current) return;
    const timer = setTimeout(() => complete('Entrance artwork did not load. Please retry the preview.'), 10000);
    return () => clearTimeout(timer);
  }, [ready, complete]);
  const count = asset.format === 'atlas' ? asset.frameCount : asset.format === 'frames' ? asset.frames.length : 1;
  const expectedLoads = asset.format === 'atlas' ? 1 : count;
  const imageLoaded = (i: number) => {
    if (ended.current) return;
    loaded.current.add(i);
    if (loaded.current.size === expectedLoads) setReady(true);
  };

  useEffect(() => {
    if (!ready || reducedMotion === null || width <= 0 || ended.current) return;
    // A room entrance is ephemeral. Do not replay it on foreground, or run an
    // invisible atlas loop after the app is minimized. Store previews may resume.
    if (!active) { if (!loop) complete(); return; }
    if (!reportedStart.current) { reportedStart.current = true; callback.current.onStart?.(); }
    const duration = compact && !cinematic ? atlasPreviewDurationMs(variant) : entranceDurationMs(variant);
    if (startedAt.current === null || loop) startedAt.current = Date.now();
    const offset = Math.min(duration, Math.max(0, Date.now() - startedAt.current));
    const remaining = loop ? duration : duration - offset;
    if (!loop && remaining <= 0) { complete(); return; }
    if (reducedMotion) {
      // Match the collection's middle-frame poster rather than an authored
      // opening frame, which can contain only the beginning of a fade-in.
      setIndex(Math.floor(count / 2)); phase.setValue(.5);
      const timer = loop ? undefined : setTimeout(() => complete(), remaining);
      return () => { if (timer) clearTimeout(timer); };
    }
    let alive = true, raf = 0, start: number | undefined, last = -1;
    phase.setValue(loop ? 0 : offset / duration);
    const animation = Animated.timing(phase, { toValue: 1, duration: remaining, easing: Easing.linear, useNativeDriver: true, isInteraction: false });
    const motion = loop ? Animated.loop(animation) : animation;
    const finish = () => { if (alive) { alive = false; cancelAnimationFrame(raf); motion.stop(); complete(); } };
    const tick = (now: number) => {
      if (!alive || ended.current) return;
      if (start === undefined) start = now;
      const elapsed = (loop ? 0 : offset) + now - start;
      if (!loop && elapsed >= duration) { finish(); return; }
      const next = cinematic ? cinematicFrameAt(variant, elapsed, duration, count, loop)
        : entranceFrameAt(elapsed, duration, count, loop);
      if (next !== last) { last = next; setIndex(next); }
      raf = requestAnimationFrame(tick);
    };
    // RAF can be suspended or native completion can be dropped. The queue still
    // receives one terminal event, and an image error cannot emit a second one.
    const watchdog = loop ? undefined : setTimeout(finish, remaining + 250);
    motion.start();
    raf = requestAnimationFrame(tick);
    return () => { alive = false; cancelAnimationFrame(raf); motion.stop(); if (watchdog) clearTimeout(watchdog); };
  }, [cinematic, compact, count, loop, phase, ready, width, reducedMotion, active, complete, variant]);

  // Move only the sprite. No transform, padding or layout animation reaches RoomScreen.
  const crop = entranceContentRect(asset.format === 'atlas' ? variant : '');
  const aspect = entranceContentAspectRatio(frameAspect, crop);
  const fitted = fitEntranceArtwork(width, bounds.height, aspect, compact);
  // Build camera tracks once per layout. The internal wing / wheel action
  // updates locally without restarting any native motion or room animation.
  const scene = useMemo(() => cinematic ? cinematicMotion(variant, width, bounds.height, aspect) : null,
    [cinematic, variant, width, bounds.height, aspect]);
  const motion = useMemo(() => {
    if (scene) {
      const { inputRange } = scene;
      return {
        opacity: phase.interpolate({ inputRange: [0, .08, .86, .98, 1], outputRange: [0, 1, 1, 0, 0] }),
        transform: [
          { translateX: phase.interpolate({ inputRange, outputRange: scene.x }) },
          { translateY: phase.interpolate({ inputRange, outputRange: scene.y }) },
          { rotate: phase.interpolate({ inputRange, outputRange: scene.roll }) },
          { scale: phase.interpolate({ inputRange, outputRange: scene.scale }) },
        ],
      };
    }
    const travel = fitted.travelY * (airborne ? 1 : .4);
    return {
      opacity: phase.interpolate({ inputRange: [0, .1, .84, 1], outputRange: [0, 1, 1, 0] }),
      transform: [
        { translateX: phase.interpolate(entranceTravel(width, compact, centered)) },
        { translateY: phase.interpolate({ inputRange: [0, .22, .78, 1], outputRange: [travel, 0, 0, -travel] }) },
        { scale: phase.interpolate({ inputRange: [0, .22, .78, 1], outputRange: [.94, 1, 1.018, 1.025] }) },
      ],
    };
  }, [scene, phase, width, compact, centered, airborne, fitted.travelY]);
  const artworkError = () => complete('Entrance artwork could not be opened. Please retry the preview.');
  const frameWidth = scene?.frameWidth ?? fitted.width, frameHeight = scene?.frameHeight ?? fitted.height;
  const atlasLayout = asset.format === 'atlas' ? atlasCropLayout(frameWidth, frameHeight, asset.columns, asset.rows, index, crop) : null;
  // In jet-v2 the first nose extends six pixels into the next 313.5 px
  // cell on each row. Shift only the clipping seam, not the artwork.
  const jetSeam = cinematic && variant === 'private_jet' ? frameWidth * .022 : 0;
  const leftInset = index % 4 === 1 ? jetSeam : 0;
  const rightExtension = index % 4 === 0 ? jetSeam : 0;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={e => { const next = e.nativeEvent.layout; if (next.width > 0) setBounds(previous => ({ width: next.width, height: next.height > 0 ? next.height : previous.height })); }} style={compact ? styles.compact : styles.root}>
      {!cinematic && <EntranceAtmosphere phase={phase} variant={variant} visible={ready && active} reducedMotion={reducedMotion !== false}/>}
      <Animated.View style={{ width: frameWidth, height: frameHeight, opacity: ready ? motion.opacity : 0, transform: reducedMotion ? [] : motion.transform }}>
        {asset.format === 'atlas' ? <View style={{
          left: leftInset, width: frameWidth - leftInset + rightExtension, height: frameHeight, overflow: 'hidden',
        }}>
          <Image source={asset.source} fadeDuration={0} resizeMode="stretch" resizeMethod="scale" onLoad={event => { const source = event?.nativeEvent?.source; if (source?.width && source?.height) setFrameAspect(atlasFrameAspectRatio(source.width, source.height, asset.columns, asset.rows)); imageLoaded(0); }} onError={artworkError} style={cinematic && atlasLayout ? {
            position: 'absolute', left: 0, top: 0, width: atlasLayout.width, height: atlasLayout.height,
            // Transform the loaded sheet instead of relaying out a large image on every wingbeat.
            transform: [{ translateX: atlasLayout.left - leftInset }, { translateY: atlasLayout.top }],
          } : { position: 'absolute', ...atlasLayout }}/>
        </View> : asset.frames.map((source, i) => <Image key={i} source={source} fadeDuration={0} resizeMode="contain" onLoad={() => imageLoaded(i)} onError={artworkError} style={[StyleSheet.absoluteFill, { opacity: i === index ? 1 : 0 }]}/>)}
        {cinematic && variant === 'celestial_sovereign' && <PalaceVignette/>}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent' },
  compact: { width: '100%', height: 170, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent' },
});
