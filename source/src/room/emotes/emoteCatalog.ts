// The room emoticons: one glossy round face with small plush ears, in twelve moods.
// Each mood has its own face, its own body movement and its own little effects,
// so none of them is a recoloured copy of another.
import type { Track, Tracks } from "./emoteMotion";

export type EyeKey = "open" | "happy" | "closed" | "heart" | "wide" | "wink" | "angry" | "side" | "teary";
export type MouthKey = "smile" | "laugh" | "o" | "grit" | "wail" | "kiss" | "tiny" | "shy" | "grin";
export type PartKey = "hand" | "glasses" | "hat" | "flush" | "blushBig" | "heart" | "tear" | "stream" | "zzz" | "spark" | "steam" | "vein" | "exclaim" | "confetti";
/** A part placed on the figure: position and width in hundredths of the figure, optional pivot and colour. */
export type Layer = { part: PartKey; x: number; y: number; w: number; origin?: string; tint?: string; flip?: boolean; tracks?: Tracks; rides?: boolean };
export type Emote = {
  id: string; name: string;
  /** Length of one loop in milliseconds, and how many loops one play lasts. */
  duration: number; loops: number;
  /** The moment of the loop that shows the mood best; used for still pictures. */
  pose: number;
  eyes: EyeKey; mouth: MouthKey; blush: number;
  body: Tracks; eyeTracks?: Tracks; mouthTracks?: Tracks; ears: readonly [Tracks, Tracks];
  /** Parts that move with the face (hands, hat, glasses) have rides set; the rest float around it. */
  layers: readonly Layer[];
};

const mirror = (track: Track): Track => track.map(([t, v]) => [t, -v] as const);
const ears = (left: Track): readonly [Tracks, Tracks] => [{ rotate: left }, { rotate: mirror(left) }];
const still = (v: number): Track => [[0, v], [1, v]];
/** A particle that appears at `from`, drifts by (dx, dy) and is gone by `to`. */
const drift = (from: number, to: number, dx: number, dy: number, grow: readonly [number, number] = [1, 1], top = 1): Tracks => {
  const a = Math.max(from, 0.0001), b = Math.min(to, 0.9999), fadeIn = a + (b - a) * 0.18, fadeOut = b - (b - a) * 0.22;
  const path = (v: number): Track => [[0, 0], [a, 0], [b, v], [1, v]];
  return {
    opacity: [[0, 0], [a, 0], [fadeIn, top], [fadeOut, top], [b, 0], [1, 0]],
    translateX: path(dx), translateY: path(dy),
    scale: [[0, grow[0]], [a, grow[0]], [b, grow[1]], [1, grow[1]]],
  };
};
const blink: Tracks = { scaleY: [[0, 1], [0.44, 1], [0.5, 0.1], [0.56, 1], [1, 1]] };
const CONFETTI = ["#FF5D8F", "#FFD23F", "#4CC9F0", "#7CF29C", "#B388FF", "#FF9F1C"];

export const EMOTES: readonly Emote[] = [
  {
    id: "hello", name: "Hello", duration: 1200, loops: 3, pose: 0.25, eyes: "open", mouth: "laugh", blush: 0.7,
    body: { rotate: [[0, 0], [0.25, -6], [0.5, 0], [0.75, 6], [1, 0]], translateY: [[0, 0], [0.25, -3], [0.5, 0], [0.75, -3], [1, 0]] },
    eyeTracks: blink, mouthTracks: { scaleY: [[0, 0.85], [0.5, 1.05], [1, 0.85]] },
    ears: [{ rotate: [[0, 0], [0.25, 12], [0.5, 0], [0.75, -9], [1, 0]] }, { rotate: [[0, 0], [0.25, 9], [0.5, 0], [0.75, -12], [1, 0]] }],
    layers: [
      { part: "hand", x: 66, y: 34, w: 44, origin: "30% 90%", rides: true, tracks: { rotate: [[0, -16], [0.25, 24], [0.5, -16], [0.75, 24], [1, -16]] } },
      { part: "spark", x: 80, y: -10, w: 26, tracks: { scale: [[0, 0.3], [0.25, 1], [0.5, 0.3], [0.75, 1], [1, 0.3]], opacity: [[0, 0.2], [0.25, 1], [0.5, 0.2], [0.75, 1], [1, 0.2]] } },
    ],
  },
  {
    id: "laugh", name: "Laugh", duration: 700, loops: 5, pose: 0.25, eyes: "happy", mouth: "laugh", blush: 0.7,
    body: { translateY: [[0, 0], [0.25, -7], [0.5, 0], [0.75, -7], [1, 0]], rotate: [[0, -5], [0.5, 5], [1, -5]] },
    mouthTracks: { scaleY: [[0, 1], [0.25, 1.15], [0.5, 1], [0.75, 1.15], [1, 1]] },
    ears: ears([[0, 0], [0.25, 14], [0.5, 0], [0.75, 14], [1, 0]]),
    layers: [
      { part: "tear", x: -12, y: 30, w: 28, tracks: { ...drift(0, 0.62, -10, 8), rotate: still(60) } },
      { part: "tear", x: 84, y: 30, w: 28, tracks: { ...drift(0.3, 0.95, 10, 8), rotate: still(-60) } },
    ],
  },
  {
    id: "love", name: "Love", duration: 1400, loops: 3, pose: 0.3, eyes: "heart", mouth: "smile", blush: 1,
    body: { translateY: [[0, 0], [0.5, -4], [1, 0]], scale: [[0, 1], [0.5, 1.04], [1, 1]] },
    eyeTracks: { scale: [[0, 1], [0.2, 1.25], [0.4, 1], [0.6, 1.18], [0.8, 1], [1, 1]] },
    ears: ears([[0, 0], [0.5, 10], [1, 0]]),
    layers: [
      { part: "heart", x: -14, y: 6, w: 36, tracks: drift(0, 0.7, -4, -30, [0.5, 1]) },
      { part: "heart", x: 74, y: -4, w: 40, tracks: drift(0.3, 1, 5, -32, [0.5, 1.05]) },
      { part: "heart", x: 32, y: -22, w: 30, tracks: drift(0.15, 0.85, 0, -26, [0.5, 1]) },
    ],
  },
  {
    id: "cry", name: "Cry", duration: 900, loops: 4, pose: 0.5, eyes: "teary", mouth: "wail", blush: 0.5,
    body: { translateX: [[0, 0], [0.125, -1.6], [0.375, 1.6], [0.625, -1.6], [0.875, 1.6], [1, 0]], translateY: still(2) },
    mouthTracks: { scaleY: [[0, 1], [0.5, 1.15], [1, 1]] },
    ears: ears([[0, -10], [0.5, -14], [1, -10]]),
    layers: [
      { part: "stream", x: 9, y: 50, w: 40, origin: "50% 0%", rides: true, tracks: { scaleY: [[0, 0.8], [0.5, 1], [1, 0.8]] } },
      { part: "stream", x: 51, y: 50, w: 40, origin: "50% 0%", rides: true, tracks: { scaleY: [[0, 1], [0.5, 0.8], [1, 1]] } },
      { part: "tear", x: 2, y: 80, w: 18, tracks: drift(0, 0.8, -9, 10) },
      { part: "tear", x: 80, y: 80, w: 18, tracks: drift(0.35, 1, 9, 10) },
    ],
  },
  {
    id: "angry", name: "Angry", duration: 600, loops: 5, pose: 0.5, eyes: "angry", mouth: "grit", blush: 0,
    body: { translateX: [[0, 0], [0.25, -2.6], [0.75, 2.6], [1, 0]] },
    ears: ears([[0, 12], [0.5, 18], [1, 12]]),
    layers: [
      { part: "flush", x: 0, y: 0, w: 100, rides: true, tracks: { opacity: [[0, 0.15], [0.5, 0.5], [1, 0.15]] } },
      { part: "vein", x: 62, y: 6, w: 30, rides: true, tracks: { scale: [[0, 0.8], [0.5, 1.25], [1, 0.8]] } },
      { part: "steam", x: -18, y: 0, w: 38, tracks: drift(0, 1, -5, -20, [0.5, 1.2], 0.95) },
      { part: "steam", x: 80, y: 6, w: 34, tracks: drift(0.4, 1, 5, -18, [0.5, 1.15], 0.95) },
    ],
  },
  {
    id: "wow", name: "Wow", duration: 1100, loops: 3, pose: 0.3, eyes: "wide", mouth: "o", blush: 0.4,
    body: {
      translateY: [[0, 0], [0.12, 3], [0.3, -12], [0.5, 0], [0.6, 2], [0.72, 0], [1, 0]],
      scaleY: [[0, 1], [0.12, 0.9], [0.3, 1.08], [0.5, 0.94], [0.62, 1.02], [0.72, 1], [1, 1]],
      scaleX: [[0, 1], [0.12, 1.08], [0.3, 0.95], [0.5, 1.05], [0.72, 1], [1, 1]],
    },
    eyeTracks: { scale: [[0, 1], [0.3, 1.18], [0.72, 1.05], [1, 1]] }, mouthTracks: { scale: [[0, 0.8], [0.3, 1.35], [1, 0.8]] },
    ears: ears([[0, 0], [0.3, 26], [0.55, -8], [0.72, 0], [1, 0]]),
    layers: [{ part: "exclaim", x: 76, y: -30, w: 40, tracks: { scale: [[0, 0], [0.2, 0], [0.34, 1.3], [0.46, 1], [0.85, 1], [1, 0]], rotate: still(12), opacity: [[0, 0], [0.2, 0], [0.3, 1], [0.85, 1], [1, 0]] } }],
  },
  {
    id: "sleepy", name: "Sleepy", duration: 2200, loops: 2, pose: 0.5, eyes: "closed", mouth: "tiny", blush: 0.6,
    body: { rotate: [[0, -5], [0.5, -9], [1, -5]], scale: [[0, 1], [0.5, 1.04], [1, 1]], translateY: [[0, 2], [0.5, 4], [1, 2]] },
    mouthTracks: { scale: [[0, 1], [0.5, 1.35], [1, 1]] },
    ears: ears([[0, -6], [0.5, -10], [1, -6]]),
    layers: [
      { part: "zzz", x: 64, y: 0, w: 22, tracks: drift(0, 0.6, 6, -14, [0.6, 1]) },
      { part: "zzz", x: 76, y: -20, w: 30, tracks: drift(0.25, 0.85, 6, -14, [0.6, 1]) },
      { part: "zzz", x: 88, y: -46, w: 40, tracks: drift(0.5, 1, 5, -12, [0.6, 1.05]) },
    ],
  },
  {
    id: "cool", name: "Cool", duration: 1600, loops: 2, pose: 0.6, eyes: "closed", mouth: "grin", blush: 0.3,
    body: { rotate: [[0, 0], [0.3, 0], [0.5, 7], [0.8, 7], [1, 0]], translateY: [[0, 0], [0.5, -2], [1, 0]] },
    ears: ears([[0, 0], [0.5, -8], [1, 0]]),
    layers: [
      { part: "glasses", x: 0, y: 0, w: 100, rides: true, tracks: { translateY: [[0, 0], [0.35, 0], [0.5, 3], [0.8, 3], [0.9, 0], [1, 0]] } },
      { part: "spark", x: 14, y: 30, w: 28, rides: true, tracks: { opacity: [[0, 0], [0.52, 0], [0.6, 1], [0.72, 0], [1, 0]], scale: [[0, 0.4], [0.52, 0.4], [0.6, 1.2], [0.72, 0.5], [1, 0.4]] } },
      { part: "spark", x: 80, y: -8, w: 26, tracks: { opacity: [[0, 0.9], [0.2, 0.1], [0.5, 0.1], [0.8, 0.9], [1, 0.9]], scale: [[0, 1], [0.2, 0.4], [0.5, 0.4], [0.8, 1], [1, 1]] } },
    ],
  },
  {
    id: "clap", name: "Clap", duration: 500, loops: 6, pose: 0.5, eyes: "happy", mouth: "laugh", blush: 0.7,
    body: { translateY: [[0, 0], [0.5, -3], [1, 0]] },
    mouthTracks: { scaleY: [[0, 0.9], [0.5, 1.1], [1, 0.9]] },
    ears: ears([[0, 0], [0.5, 10], [1, 0]]),
    layers: [
      { part: "hand", x: 4, y: 64, w: 44, rides: true, tracks: { translateX: [[0, -9], [0.5, 9], [1, -9]], rotate: [[0, -14], [0.5, 10], [1, -14]] } },
      { part: "hand", x: 52, y: 64, w: 44, flip: true, rides: true, tracks: { translateX: [[0, 9], [0.5, -9], [1, 9]], rotate: [[0, 14], [0.5, -10], [1, 14]] } },
      { part: "spark", x: 30, y: 54, w: 40, tracks: { scale: [[0, 0.2], [0.42, 0.2], [0.5, 1.3], [0.7, 0.6], [1, 0.2]], opacity: [[0, 0], [0.42, 0], [0.5, 1], [0.72, 0], [1, 0]] } },
      { part: "spark", x: 6, y: 52, w: 20, tracks: drift(0.5, 0.85, -14, -10) },
      { part: "spark", x: 74, y: 52, w: 20, tracks: drift(0.5, 0.85, 14, -10) },
    ],
  },
  {
    id: "kiss", name: "Kiss", duration: 1300, loops: 2, pose: 0.6, eyes: "wink", mouth: "kiss", blush: 0.85,
    body: { rotate: [[0, 0], [0.3, 8], [0.6, 8], [1, 0]], translateX: [[0, 0], [0.3, 3], [0.6, 3], [1, 0]] },
    mouthTracks: { scale: [[0, 1], [0.3, 1.3], [0.45, 1], [1, 1]] },
    ears: ears([[0, 0], [0.3, -10], [0.6, -6], [1, 0]]),
    layers: [{ part: "heart", x: 54, y: 52, w: 30, tracks: { ...drift(0.3, 1, 30, -52, [0.5, 1.6]), rotate: [[0, 0], [0.3, 0], [1, 18]] } }],
  },
  {
    id: "shy", name: "Shy", duration: 1500, loops: 2, pose: 0.5, eyes: "side", mouth: "shy", blush: 0,
    body: { rotate: [[0, 0], [0.25, -5], [0.75, 5], [1, 0]], translateY: [[0, 1.5], [0.5, 3], [1, 1.5]] },
    ears: ears([[0, -12], [0.5, -18], [1, -12]]),
    layers: [
      { part: "blushBig", x: 0, y: 0, w: 100, rides: true, tracks: { opacity: [[0, 0.6], [0.5, 1], [1, 0.6]] } },
      { part: "hand", x: -2, y: 62, w: 40, rides: true, tracks: { translateY: [[0, 14], [0.3, 0], [0.8, 0], [1, 14]] } },
      { part: "hand", x: 62, y: 62, w: 40, flip: true, rides: true, tracks: { translateY: [[0, 14], [0.3, 0], [0.8, 0], [1, 14]] } },
      { part: "tear", x: 84, y: 4, w: 20, tracks: drift(0.3, 0.9, 0, 12) },
    ],
  },
  {
    id: "party", name: "Party", duration: 800, loops: 4, pose: 0.25, eyes: "happy", mouth: "laugh", blush: 0.7,
    body: { translateY: [[0, 0], [0.25, -8], [0.5, 0], [0.75, -4], [1, 0]], rotate: [[0, -7], [0.5, 7], [1, -7]] },
    ears: ears([[0, 0], [0.25, 18], [0.5, 0], [0.75, 10], [1, 0]]),
    layers: [
      { part: "hat", x: 22, y: -26, w: 56, origin: "50% 95%", rides: true, tracks: { rotate: [[0, -5], [0.5, 5], [1, -5]] } },
      ...CONFETTI.map((tint, i): Layer => ({
        part: "confetti", tint, x: [-2, 18, 64, 90, 40, 78][i], y: [-12, -30, -32, -8, -40, -22][i], w: [15, 13, 15, 13, 12, 14][i],
        tracks: { ...drift([0, 0.2, 0.05, 0.35, 0.5, 0.1][i], 1, [-5, 4, -3, 5, 0, -4][i], 56), rotate: [[0, 0], [1, 360]] },
      })),
    ],
  },
];

export const EMOTE_IDS = EMOTES.map((emote) => emote.id);
export const emoteById = (id: string | null | undefined) => EMOTES.find((emote) => emote.id === id) ?? null;
/** How long one play lasts in milliseconds. */
export const emotePlayTime = (emote: Emote) => emote.duration * emote.loops;
/** Short code that fits the room reaction record (at most 12 characters). */
export const emoteCode = (id: string) => `e:${id}`;
export const emoteFromCode = (code: string | null | undefined) => (code?.startsWith("e:") ? emoteById(code.slice(2)) : null);
