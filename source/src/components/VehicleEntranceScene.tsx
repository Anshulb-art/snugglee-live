import React, { memo, useMemo } from 'react';
import { Animated, Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import { entrancePalette } from './entrancePlayback';
import {
  bodyShutter, curvesFor, doorLift, exhaustPaths, roadFor, rotorCurves, stageBeats,
  type CinematicEntranceVariant, type VehicleClip, type VehicleShot, type VehicleStage,
} from './vehicleEntranceMotion';
import { ROSSO_ART, ROTOR_ART, TRAIL_ART, VEHICLE_ART, type RotorTexture } from './vehicleEntranceTextures';
import {
  Coachwork, RossoGlass, TyreContact, VehicleGroundLight, VehicleLens, VehicleLightSweep, VehicleRoadReflection,
} from './VehicleEntranceLighting';

type ImageEvents = { onReady: (source: ImageSourcePropType) => void; onError: () => void };
type Palette = ReturnType<typeof entrancePalette>;
const optionalImage = { fadeDuration: 0, resizeMode: 'stretch', accessible: false, resizeMethod: 'scale' } as const;
const track = (phase: Animated.Value, inputRange: number[], outputRange: number[]) =>
  phase.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
const angle = (phase: Animated.Value, inputRange: number[], values: number[]) =>
  phase.interpolate({ inputRange, outputRange: values.map(degrees => `${degrees}deg`), extrapolate: 'clamp' });
const shotTime = (shot: VehicleShot, points: number[]) => {
  const start = shot.keys[0][0], end = shot.keys.at(-1)![0];
  return points.map(p => start + (end - start) * p);
};

export function requiredVehicleArtwork(clip: VehicleClip) {
  return clip.shots.flatMap(({ art }) => art === 'rosso-wings'
    ? [ROSSO_ART.closed, ROSSO_ART.cabin, ...ROSSO_ART.doors.map(d => d.source)]
    : [VEHICLE_ART[art]]);
}

function BodyImage({ source, onReady, onError, frame }: ImageEvents & {
  source: ImageSourcePropType; frame?: { left: number; top: number; width: number; height: number };
}) {
  return <Image {...optionalImage} source={source} onLoad={() => onReady(source)} onError={onError}
    style={frame ? { position: 'absolute', ...frame } : StyleSheet.absoluteFill}/>;
}

export const VehicleEntranceScene = memo(function VehicleEntranceScene({
  phase, variant, clip, stage, onReady, onError, visible, compact = false,
}: ImageEvents & {
  phase: Animated.Value; variant: CinematicEntranceVariant; clip: VehicleClip; stage: VehicleStage;
  visible: boolean; compact?: boolean;
}) {
  const palette = useMemo(() => entrancePalette(variant), [variant]);
  const sweep = useMemo(() => {
    const keys = stageBeats(variant).flatMap(([s, e]) => [s, s + (e - s) * .41, e]);
    const values = keys.map((_, i) => i % 3 === 1 ? (variant === 'flight_supercar' ? .68 : .3) : 0);
    return {
      alpha: track(phase, keys, values),
      translateX: track(phase, [0, .5, 1], [-stage.width * .27, 0, stage.width * .29]),
    };
  }, [phase, stage.width, variant]);
  return <View testID="vehicle-entrance-scene" pointerEvents="none"
    style={[StyleSheet.absoluteFill, { opacity: visible ? 1 : 0 }]}>
    <VehicleLightSweep palette={palette} {...sweep}/>
    {clip.shots.map(shot => <VehicleShotLayer key={shot.art} {...{ phase, shot, stage, palette, onReady, onError }}/>)}
    {!compact && <Pavement shot={clip.shots[0]} {...{ phase, stage, palette }}/>}
  </View>;
});

// Two depths of reflected light on wet asphalt. Closest flecks traverse
// the frame fastest. Rosso's reflections and wheels stop on the same beat.
const Pavement = memo(function Pavement({ phase, shot, stage, palette }: {
  phase: Animated.Value; shot: VehicleShot; stage: VehicleStage; palette: Palette;
}) {
  const road = roadFor(shot);
  if (!road) return null;
  const { width, height, size } = stage;
  const total = road.outputRange.at(-1)!;
  const count = Math.ceil(total) + 1;
  const alpha = track(phase, [0, .1, .32, .62, .86, 1], [0, .32, .58, .36, .51, 0]);
  return <Animated.View testID="vehicle-pavement" style={[StyleSheet.absoluteFill, { opacity: alpha }]}>
    {Array.from({ length: count }, (_, i) => {
      const near = i % 2 === 0;
      const drift = size * (near ? 1.35 : .97) * shot.facing;
      const offset = (i + .4) * total / count;
      const w = size * [.34, .23, .42, .25, .48][i % 5];
      const h = size * (near ? .033 : .017);
      return <Animated.View key={i} style={{
        position: 'absolute', width: w, height: h, left: (width - w) / 2,
        top: height * (near ? .928 : .857) + h * ((i % 3) - 1) * .44,
        transform: [{ translateX: track(phase, road.inputRange, road.outputRange.map(d => (offset - d) * drift)) }],
      }}>
        <VehicleRoadReflection width={w} height={h} color={near ? palette.accent : palette.glow}/>
      </Animated.View>;
    })}
  </Animated.View>;
});

const VehicleShotLayer = memo(function VehicleShotLayer({ phase, shot, stage, palette, onReady, onError }: ImageEvents & {
  phase: Animated.Value; shot: VehicleShot; stage: VehicleStage; palette: Palette;
}) {
  const { width, size, top } = stage, unit = size / 720;
  const drive = useMemo(() => {
    const [x, y, z, roll, opacity] = curvesFor(shot);
    // The illustrations already contain their perspective. Keep the vehicle,
    // wheels and lights on a single plane through the whole pass.
    return {
      opacity: phase.interpolate(opacity),
      transform: [
        { translateX: track(phase, x.inputRange, x.outputRange.map(v => v * width)) },
        { translateY: track(phase, y.inputRange, y.outputRange.map(v => v * size)) },
        { rotateZ: angle(phase, roll.inputRange, roll.outputRange) },
        { scale: phase.interpolate(z) },
        ...(shot.mirror ? [{ scaleX: -1 }] : []),
      ],
    };
  }, [phase, shot, size, width]);
  const [floorX, floorY] = shot.floor ?? shot.tail;
  return <>
    <Animated.View testID={`vehicle-shot-${shot.art}`} style={[{
      position: 'absolute', left: (width - size) / 2, top, width: size, height: size / 2,
    }, drive]}>
      {shot.ground && <View style={{ position: 'absolute', left: floorX * unit - size * .49,
        top: floorY * unit - size * .07 }}>
        <VehicleGroundLight width={size * .98} height={size * .154} palette={palette} asphalt={!!roadFor(shot)}/>
      </View>}
      <VehicleReflections {...{ phase, shot, unit, palette }}/>
      <View style={{ position: 'absolute', top: unit * 190, left: 0 }}>
        <TyreContact art={shot.art} unit={unit}/>
      </View>
      <VehicleTrail {...{ phase, shot, unit }}/>
      {shot.art === 'rosso-wings'
        ? <RossoBody {...{ phase, unit, onReady, onError }}/>
        : <BodyImage source={VEHICLE_ART[shot.art]} onReady={onReady} onError={onError}/>}
      {(ROTOR_ART[shot.art] ?? []).map((wheel, i) => <Rotor key={i} {...{ phase, shot, wheel, unit }}/>)}
      <VehicleLamps {...{ phase, shot, unit, palette }}/>
      <Coachwork art={shot.art} color={palette.glow} {...{ phase, unit }}/>
    </Animated.View>
    <ExhaustSparks {...{ phase, shot, stage, palette }}/>
  </>;
});

function VehicleTrail({ phase, shot, unit }: { phase: Animated.Value; shot: VehicleShot; unit: number }) {
  const strength = shot.trailStrength ?? 1;
  const [x, y] = shot.tail;
  const width = (shot.ground ? 475 : 550) * unit;
  const height = width / (shot.trail === 'vapor' ? 5.1 : 5.8);
  const parked = shot.light === 'doors';
  const time = shotTime(shot, parked ? [0, .124, .205, .267, .819, .858, .94, 1]
    : [0, .14, .28, .45, .63, .76, .9, 1]);
  const stretch = [.33, .94, .68, .28, .29, .46, 1.22, .89];
  const offset = stretch.map((s, i) => shot.facing * width * ((1 - s) * .5 - (i === 6 ? .05 : 0)));
  const energy = parked ? [0, .73, .22, 0, 0, .5, .99, 0] : [0, .82, .32, .03, .04, .18, .87, 0];
  const opacity = track(phase, time, energy.map(v => v * strength));
  return <Animated.View testID={`vehicle-trail-${shot.trail}`} style={{
    position: 'absolute', left: x * unit - (shot.facing === 1 ? width : 0),
    top: y * unit - height * .47, width, height,
    opacity, transform: [
      { translateX: track(phase, time, offset) },
      { translateY: track(phase, time, [0, -4, 2, 8, -3, 2, -7, -11].map(v => unit * v)) },
      { rotateZ: shot.facing === 1 ? '-7deg' : '7deg' },
      { scaleX: track(phase, time, stretch) },
      { scaleY: track(phase, time, [.45, .86, 1.1, .68, .89, .81, 1.17, .72]) },
    ],
  }}>
    <Image {...optionalImage} source={TRAIL_ART[shot.trail]} style={[StyleSheet.absoluteFill,
      { transform: [{ scaleX: shot.facing }] }]}/>
  </Animated.View>;
}

function Rotor({ phase, shot, wheel, unit }: { phase: Animated.Value; shot: VehicleShot; wheel: RotorTexture; unit: number }) {
  const [source, x, y, rx, ry, tilt] = wheel;
  const diameter = 2 * ry * unit;
  const { times, angles, opacity } = useMemo(() => rotorCurves(shot, ry), [shot, ry]);
  return <View style={{
    position: 'absolute', left: x * unit - diameter / 2, top: y * unit - diameter / 2,
    width: diameter, height: diameter, transform: [{ rotateZ: `${tilt}deg` }, { scaleX: rx / ry }],
  }}>
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: track(phase, times, opacity),
      transform: [{ rotateZ: angle(phase, times, angles) }] }]}>
      <Image {...optionalImage} source={source} style={StyleSheet.absoluteFill}/>
    </Animated.View>
  </View>;
}

// A short pool of spill on the road, aligned to each actual lamp. This
// is reflected light only, so no second copy of the vehicle is rendered.
function VehicleReflections({ phase, shot, unit, palette }: {
  phase: Animated.Value; shot: VehicleShot; unit: number; palette: Palette;
}) {
  const time = shotTime(shot, [0, .16, .33, .54, .74, .91, 1]);
  const w = 145 * unit, h = 47 * unit;
  const floor = shot.floor?.[1] ?? 334;
  return shot.lamps.map(([x], i) => <Animated.View key={i} style={{
    position: 'absolute', left: (x + 31 * shot.facing) * unit - w / 2,
    top: floor * unit - h * .21, width: w, height: h,
    opacity: track(phase, time, [.05, .72, .43, .58, .39, .74, .06]),
    transform: [
      { translateX: track(phase, time, [-21, -6, 9, 0, -8, 6, 20].map(v => v * unit * shot.facing)) },
      { scaleX: track(phase, time, [.86, 1.43, 1.04, .87, 1, 1.8, 1]) },
    ],
  }}>
    <VehicleRoadReflection width={w} height={h} color={shot.tailLights ? '#FD3F43' : palette.glow}/>
  </Animated.View>);
}

function VehicleLamps({ phase, shot, unit, palette }: { phase: Animated.Value; shot: VehicleShot; unit: number; palette: Palette }) {
  const time = shotTime(shot, [0, .14, .27, .43, .58, .76, .88, 1]);
  const energy = shot.light === 'gold' ? [.02, .51, .96, .25, .59, .44, .96, 0]
    : shot.light === 'approach' || shot.light === 'retreat' ? [0, .37, .82, .54, .92, .58, .83, 0]
    : [0, .78, .34, .78, .38, .66, .97, 0];
  const w = unit * 111, h = unit * 41;
  return shot.lamps.map(([x, y], i) => <Animated.View key={i} style={{
    position: 'absolute', left: x * unit - w / 2, top: y * unit - h / 2, width: w, height: h,
    opacity: track(phase, time, energy.map(v => i === 1 ? v * .72 : v)),
    transform: [{ scaleX: track(phase, time, [.6, .94, 1.35, .8, 1.22, .82, 1.65, .44]) }],
  }}>
    <VehicleLens color={shot.tailLights ? '#FF605E' : palette.glow} width={w} height={h}/>
  </Animated.View>);
}

const ExhaustSparks = memo(function ExhaustSparks({ phase, shot, stage, palette }: {
  phase: Animated.Value; shot: VehicleShot; stage: VehicleStage; palette: Palette;
}) {
  const paths = useMemo(() => exhaustPaths(shot, stage), [shot, stage]);
  return paths.map(({ times, origin, drift, size, alpha }, i) => <Animated.View key={i}
    style={{ position: 'absolute', left: origin[0], top: origin[1], width: size * (1 + (i % 3) * .6),
      height: Math.max(1, size * .36), borderRadius: size / 2,
      backgroundColor: i % 3 === 0 ? palette.glow : palette.accent, opacity: track(phase, times, [0, alpha, 0]),
      transform: [
        { translateX: track(phase, times, [0, drift[0] * .18, drift[0]]) },
        { translateY: track(phase, times, [0, drift[1] * .23, drift[1]]) },
        { rotateZ: `${(i % 2 ? 17 : -13) * shot.facing}deg` },
        { scale: track(phase, times, [.42, 1.17, .33]) },
      ],
    }}/>);
});

function RossoBody({ phase, unit, onReady, onError }: ImageEvents & { phase: Animated.Value; unit: number }) {
  const closed = phase.interpolate(bodyShutter(false));
  const open = phase.interpolate(bodyShutter(true));
  const props = { onReady, onError };
  // At the closed stop the near door is seen edge-on. The two rotations
  // around its foreshortening fit the four corners to the sill and A-pillar.
  // Interpolate back to an identity transform at full lift on both doors.
  const [far, near] = ROSSO_ART.doors.map(({ name, source, box, hinge, down }) => {
    const dx = (hinge[0] - 360) * unit, dy = (hinge[1] - 180) * unit;
    const { inputRange: times, outputRange: lift } = doorLift(name);
    const atRest = (up: number, lowered: number) => track(phase, times, lift.map(v => up + (lowered - up) * (1 - v)));
    const isNear = name === 'near';
    return <Animated.View key={name} testID={`vehicle-door-${name}`} style={[StyleSheet.absoluteFill, {
      opacity: open,
      transform: [
        { translateX: atRest(dx, dx + (isNear ? 2 : -36) * unit) },
        { translateY: atRest(dy, dy + (isNear ? 27 : 6) * unit) },
        { rotateZ: angle(phase, times, lift.map(v => (isNear ? -85.4 : down) * (1 - v))) },
        { scaleY: atRest(1, isNear ? .529 : .52) },
        ...(isNear ? [{ rotateZ: angle(phase, times, lift.map(v => 27.1 * (1 - v))) }] : []),
        { translateY: -dy }, { translateX: -dx },
      ],
    }]}>
      <BodyImage {...props} source={source} frame={{ left: box[0] * unit, top: box[1] * unit,
        width: box[2] * unit, height: box[3] * unit }}/>
    </Animated.View>;
  });
  return <>
    <Animated.View testID="vehicle-body-closed" style={[StyleSheet.absoluteFill, { opacity: closed }]}>
      <BodyImage {...props} source={ROSSO_ART.closed}/>
    </Animated.View>
    {far}
    {/* The windshield and roof occlude the far door throughout its lift. */}
    <Animated.View testID="vehicle-body-open" style={[StyleSheet.absoluteFill, {
      top: 140 * unit, overflow: 'hidden', opacity: open,
    }]}>
      <RossoGlass unit={unit}/>
      <BodyImage {...props} source={ROSSO_ART.cabin}
        frame={{ left: 0, top: -140 * unit, width: 720 * unit, height: 360 * unit }}/>
    </Animated.View>
    {near}
  </>;
}
