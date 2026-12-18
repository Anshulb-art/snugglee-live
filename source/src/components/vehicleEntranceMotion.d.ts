import type { ClassicEntranceVariant } from './classicEntranceSpecs';
export type CinematicEntranceVariant = ClassicEntranceVariant | 'motorcycle';
export type Trail = 'fire' | 'ion' | 'gold' | 'vapor';
export type Point = readonly [number, number];
export type VehicleArt = 'motor-trike' | 'gilded-hypercar' | 'flight-front' | 'flight-side' | 'flight-rear' | 'red-sports-car' | 'rosso-wings' | 'obsidian-supercar' | 'pearl-roadster' | 'gold-convertible' | 'midnight-motorcycle' | 'street-motorcycle';
export type VehicleShot = Readonly<{
  art: VehicleArt; facing: -1 | 1; trail: Trail; tail: Point; lamps: readonly Point[];
  keys: readonly (readonly [number, number, number, number, number, number])[];
  light: 'surge' | 'gold' | 'approach' | 'drift' | 'retreat' | 'doors' | 'pulse' | 'coast';
  ground: boolean; floor?: Point; mirror?: boolean; tailLights?: boolean; trailStrength?: number;
}>;
export type VehicleClip = Readonly<{ poster: number; shots: readonly VehicleShot[] }>;
export type VehicleStage = Readonly<{ width: number; height: number; size: number; top: number }>;
export type NumericCurve = { inputRange: number[]; outputRange: number[]; extrapolate: 'clamp' };
export function vehicleEntranceClip(variant: CinematicEntranceVariant): VehicleClip;
export function vehicleEntranceClip(variant: string): VehicleClip | undefined;
export function vehicleStageSize(width: number, height: number, compact: boolean, variant?: CinematicEntranceVariant): VehicleStage;
export function roadFor(shot: VehicleShot): NumericCurve | undefined;
export function curvesFor(shot: VehicleShot): [NumericCurve, NumericCurve, NumericCurve, NumericCurve, NumericCurve];
export function sample(curve: NumericCurve, phase: number): number;
export function exhaustPaths(shot: VehicleShot, stage: VehicleStage): {
  times: [number, number, number]; origin: [number, number]; drift: [number, number]; size: number; alpha: number;
}[];
export function rotorCurves(shot: VehicleShot, radius?: number): { times: number[]; angles: number[]; opacity: number[] };
export function bodyShutter(open: boolean): NumericCurve;
export function doorLift(name: 'near' | 'far'): NumericCurve;
export function stageBeats(variant: CinematicEntranceVariant): [number, number][];
