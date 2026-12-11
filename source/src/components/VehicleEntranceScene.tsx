import React, { memo, useMemo } from 'react';
import { Animated, Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import { entrancePalette } from './entrancePlayback';
import {
  curvesFor, exhaustPaths, rotorCurves, stageBeats,
  type CinematicEntranceVariant, type VehicleClip, type VehicleShot, type VehicleStage,
} from './vehicleEntranceMotion';
import { ROSSO_ART, ROTOR_ART, TRAIL_ART, VEHICLE_ART, type RotorTexture } from './vehicleEntranceTextures';
import { VehicleGroundLight, VehicleLens, VehicleLightSweep } from './VehicleEntranceLighting';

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
  phase, variant, clip, stage, onReady, onError, visible,
}: ImageEvents & {
  phase: Animated.Value; variant: CinematicEntranceVariant; clip: VehicleClip; stage: VehicleStage; visible: boolean;
}) {
  const palette = useMemo(() => entrancePalette(variant), [variant]);
  const sweep = useMemo(() => {
    const keys = stageBeats(variant).flatMap(([s, e]) => [s, s + (e - s) * .41, e]);
    const values = keys.map((_, i) => i % 3 === 1 ? (variant === 'flight_supercar' ? .84 : .52) : 0);
    return {
      alpha: track(phase, keys, values),
      translateX: track(phase, [0, .5, 1], [-stage.width * .27, 0, stage.width * .29]),
    };
  }, [phase, stage.width, variant]);
  return <View testID="vehicle-entrance-scene" pointerEvents="none"
    style={[StyleSheet.absoluteFill, { opacity: visible ? 1 : 0 }]}>
    <VehicleLightSweep palette={palette} {...sweep}/>
    {clip.shots.map(shot => <VehicleShotLayer key={shot.art} {...{ phase, shot, stage, palette, onReady, onError }}/>)}
  </View>;
});

const VehicleShotLayer = memo(function VehicleShotLayer({ phase, shot, stage, palette, onReady, onError }: ImageEvents & {
  phase: Animated.Value; shot: VehicleShot; stage: VehicleStage; palette: Palette;
}) {
  const { width, size, top } = stage, unit = size / 720;
  const drive = useMemo(() => {
    const [x, y, z, roll, opacity] = curvesFor(shot);
    return {
      opacity: phase.interpolate(opacity),
      transform: [
        { translateX: track(phase, x.inputRange, x.outputRange.map(v => v * width)) },
        { translateY: track(phase, y.inputRange, y.outputRange.map(v => v * size)) },
        { rotateZ: angle(phase, roll.inputRange, roll.outputRange) },
        { scale: phase.interpolate(z) },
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
        <VehicleGroundLight width={size * .98} height={size * .154} palette={palette}/>
      </View>}
      <VehicleTrail {...{ phase, shot, unit }}/>
      {shot.art === 'rosso-wings'
        ? <RossoBody {...{ phase, unit, onReady, onError }}/>
        : <BodyImage source={VEHICLE_ART[shot.art]} onReady={onReady} onError={onError}/>}
      {(ROTOR_ART[shot.art] ?? []).map((wheel, i) => <Rotor key={i} {...{ phase, shot, wheel, unit }}/>)}
      <VehicleLamps {...{ phase, shot, unit, palette }}/>
    </Animated.View>
    <ExhaustSparks {...{ phase, shot, stage, palette }}/>
  </>;
});

function VehicleTrail({ phase, shot, unit }: { phase: Animated.Value; shot: VehicleShot; unit: number }) {
  const strength = shot.trailStrength ?? 1;
  const [x, y] = shot.tail;
  const width = (shot.ground ? 475 : 550) * unit;
  const height = width / (shot.trail === 'vapor' ? 5.1 : 5.8);
  const time = shotTime(shot, [0, .14, .28, .45, .63, .76, .9, 1]);
  const stretch = [.33, .91, 1.06, .57, .71, 1, 1.2, .69];
  const offset = stretch.map((s, i) => shot.facing * width * ((1 - s) * .5 - (i === 6 ? .05 : 0)));
  const opacity = track(phase, time, [0, .97, .88, .58, .69, .84, 1, 0].map(v => v * strength));
  const fly = shot.light === 'flyover';
  const copies = fly ? [-1, 1] : [0];
  return copies.map(side => <Animated.View key={side} testID={`vehicle-trail-${shot.trail}`} style={{
    position: 'absolute', left: x * unit - (shot.facing === 1 ? width : 0) + side * unit * 140,
    top: y * unit - height * .47 - (fly ? unit * 19 : 0), width, height,
    opacity, transform: [
      { translateX: track(phase, time, offset) },
      { translateY: track(phase, time, [0, -4, 2, 8, -3, 2, -7, -11].map(v => unit * v)) },
      { rotateZ: fly ? (side === -1 ? '23deg' : '157deg') : shot.facing === 1 ? '-7deg' : '7deg' },
      { scaleX: track(phase, time, stretch) },
      { scaleY: track(phase, time, [.45, .86, 1.1, .68, .89, .81, 1.17, .72]) },
    ],
  }}>
    <Image {...optionalImage} source={TRAIL_ART[shot.trail]} style={[StyleSheet.absoluteFill,
      { transform: [{ scaleX: shot.facing }] }]}/>
  </Animated.View>);
}

function Rotor({ phase, shot, wheel, unit }: { phase: Animated.Value; shot: VehicleShot; wheel: RotorTexture; unit: number }) {
  const [source, x, y, rx, ry, tilt] = wheel;
  const diameter = 2 * ry * unit;
  const { times, angles, opacity } = rotorCurves(shot);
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

function VehicleLamps({ phase, shot, unit, palette }: { phase: Animated.Value; shot: VehicleShot; unit: number; palette: Palette }) {
  const time = shotTime(shot, [0, .14, .27, .43, .58, .76, .88, 1]);
  const energy = shot.light === 'gold' ? [.02, .51, .96, .25, .59, .44, .96, 0]
    : shot.light === 'approach' || shot.light === 'retreat' ? [0, .37, .82, .54, .92, .58, .83, 0]
    : [0, .78, .34, .78, .38, .66, .97, 0];
  const w = unit * 138, h = unit * 50;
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
  const times = [0, .267, .31, .357, .433, .644, .703, .767, .819, 1];
  const lift = [0, 0, .09, .56, 1, 1, .88, .33, 0, 0];
  const body = [0, 0, .08, .47, 1, 1, .93, .36, 0, 0];
  const baseOpacity = track(phase, [0, .419, .448, .653, .691, 1], [1, 1, 0, 0, 1, 1]);
  const props = { onReady, onError };
  return <>
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: baseOpacity }]}>
      <BodyImage {...props} source={ROSSO_ART.closed}/>
    </Animated.View>
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: track(phase, times, body) }]}>
      <BodyImage {...props} source={ROSSO_ART.cabin}/>
    </Animated.View>
    {ROSSO_ART.doors.map(({ name, source, box, hinge, down }) => {
      const dx = (hinge[0] - 360) * unit, dy = (hinge[1] - 180) * unit;
      return <Animated.View key={name} testID={`vehicle-door-${name}`} style={[StyleSheet.absoluteFill, {
        opacity: track(phase, times, [0, 0, .32, 1, 1, 1, 1, .8, 0, 0]),
        transform: [{ translateX: dx }, { translateY: dy },
          { rotateZ: angle(phase, times, lift.map(v => down * (1 - v))) },
          { translateY: -dy }, { translateX: -dx }],
      }]}>
        <BodyImage {...props} source={source} frame={{ left: box[0] * unit, top: box[1] * unit,
          width: box[2] * unit, height: box[3] * unit }}/>
      </Animated.View>;
    })}
  </>;
}
