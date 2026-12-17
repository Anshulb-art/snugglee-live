export const ENTRANCE_DURATION_MS: 4000;
export function entranceDurationMs(variant?: string): number;
export function entranceFrameAt(elapsedMs: number, durationMs: number, count: number, loop?: boolean): number;
export function frameAt(elapsedMs: number, fps: number, count: number): number;
export function fitEntranceArtwork(width: number, height: number, aspectRatio?: number, compact?: boolean): { width: number; height: number; travelY: number; maxScale: number };
export function atlasFrameAspectRatio(width: number, height: number, columns: number, rows: number): number;
export type EntranceContentRect = Readonly<{ x: number; y: number; width: number; height: number }>;
export function entranceContentRect(variant: string): EntranceContentRect;
export function sanitizeEntranceContentRect(rect?: EntranceContentRect | null): EntranceContentRect;
export function entranceContentAspectRatio(frameAspect: number, rect?: EntranceContentRect | null): number;
export function atlasCropLayout(width: number, height: number, columns: number, rows: number, index: number, rect?: EntranceContentRect | null): { width: number; height: number; left: number; top: number };
export function entranceTravel(width: number, compact?: boolean, centered?: boolean): { inputRange: number[]; outputRange: number[] };
export function entrancePalette(variant: string): { glow: string; accent: string };
export { classicEntranceSpec } from './classicEntranceSpecs';
export function cinematicFrameAt(variant: string, elapsed: number, duration: number, count: number, loop?: boolean): number;
export function atlasPreviewDurationMs(variant: string): number;
export function cinematicMotion(variant: string, width: number, height: number, ratio: number): {
  frameWidth: number; frameHeight: number; inputRange: number[]; x: number[]; y: number[]; scale: number[]; roll: string[];
};
