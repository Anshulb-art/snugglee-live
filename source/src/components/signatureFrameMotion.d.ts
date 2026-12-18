export type SignatureKey = [number, number, number, number, number, number];
export type SignatureLayer = { sprite: 'light'|'twinkle'|'flake'|'petal'|'cinder'|'diamond'; frames: SignatureKey[] };
export function signatureFrameMotion(key: string): SignatureLayer[];
