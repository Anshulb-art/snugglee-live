import type { SignatureLayer } from './signatureFrameMotion';
export type HonorKey = 'sol'|'boreal'|'dawn'|'twin';
export const honorLayout: Record<HonorKey, {
  duration: number;
  height: number;
  faces: [number, number, number][];
}>;
export function honorMotion(art: HonorKey): SignatureLayer[];
