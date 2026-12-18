// The room emoticons: one original plush character, twelve moods.
// Each mood has its own face, its own body movement and its own little effects,
// so none of them is a recoloured copy of another.
import type { Track, Tracks } from "./emoteMotion";

export type EyeKey = "open" | "happy" | "closed" | "heart" | "wide" | "wink" | "angry" | "side" | "teary";
export type MouthKey = "smile" | "laugh" | "o" | "frown" | "wail" | "kiss" | "tiny" | "grin";
export type PartKey = "paw" | "glasses" | "hat" | "flush" | "blushBig" | "heart" | "tear" | "zzz" | "spark" | "steam" | "vein" | "exclaim" | "confetti";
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
  /** Parts that move with the body (paws, hat) have rides set; the rest float around the figure. */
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
    id: "hello", name: "Hello", duration: 1200, loops: 3, pose: 0.25, eyes: "open", mouth: "laugh", blush: 0.5,
    body: { rotate: [[0, 0], [0.25, -5], [0.5, 0], [0.75, 5], [1, 0]], translateY: [[0, 0], [0.25, -2], [0.5, 0], [0.75, -2], [1, 0]] },
    eyeTracks: blink, mouthTracks: { scaleY: [[0, 0.85], [0.5, 1.05], [1, 0.85]] },
    ears: [{ rotate: [[0, 0], [0.25, 8], [0.5, 0], [0.75, -6], [1, 0]] }, { rotate: [[0, 0], [0.25, 6], [0.5, 0], [0.75, -8], [1, 0]] }],
    layers: [
      { part: "paw", x: 68, y: 48, w: 28, origin: "30% 90%", rides: true, tracks: { rotate: [[0, -18], [0.25, 22], [0.5, -18], [0.75, 22], [1, -18]] } },
      { part: "spark", x: 80, y: 14, w: 19, tracks: { scale: [[0, 0.3], [0.25, 1], [0.5, 0.3], [0.75, 1], [1, 0.3]], opacity: [[0, 0.2], [0.25, 1], [0.5, 0.2], [0.75, 1], [1, 0.2]] } },
    ],
  },
  {
    id: "laugh", name: "Laugh", duration: 700, loops: 5, pose: 0.25, eyes: "happy", mouth: "laugh", blush: 0.6,
    body: { translateY: [[0, 0], [0.25, -5], [0.5, 0], [0.75, -5], [1, 0]], rotate: [[0, -3], [0.5, 3], [1, -3]] },
    mouthTracks: { scaleY: [[0, 1], [0.25, 1.18], [0.5, 1], [0.75, 1.18], [1, 1]] },
    ears: ears([[0, 0], [0.25, 10], [0.5, 0], [0.75, 10], [1, 0]]),
    layers: [
      { part: "tear", x: 4, y: 38, w: 18, tracks: { ...drift(0, 0.62, -9, 5), rotate: still(55) } },
      { part: "tear", x: 78, y: 38, w: 18, tracks: { ...drift(0.3, 0.95, 9, 5), rotate: still(-55) } },
    ],
  },
  {
    id: "love", name: "Love", duration: 1400, loops: 3, pose: 0.3, eyes: "heart", mouth: "smile", blush: 0.9,
    body: { translateY: [[0, 0], [0.5, -3], [1, 0]], scale: [[0, 1], [0.5, 1.03], [1, 1]] },
    eyeTracks: { scale: [[0, 1], [0.2, 1.28], [0.4, 1], [0.6, 1.2], [0.8, 1], [1, 1]] },
    ears: ears([[0, 0], [0.5, 7], [1, 0]]),
    layers: [
      { part: "heart", x: 0, y: 20, w: 27, tracks: drift(0, 0.7, -3, -28, [0.5, 1]) },
      { part: "heart", x: 70, y: 14, w: 31, tracks: drift(0.3, 1, 4, -30, [0.5, 1.05]) },
      { part: "heart", x: 39, y: 2, w: 22, tracks: drift(0.15, 0.85, 0, -24, [0.5, 1]) },
    ],
  },
  {
    id: "cry", name: "Cry", duration: 900, loops: 4, pose: 0.5, eyes: "teary", mouth: "wail", blush: 0.35,
    body: { translateX: [[0, 0], [0.125, -1.4], [0.375, 1.4], [0.625, -1.4], [0.875, 1.4], [1, 0]], translateY: still(2) },
    mouthTracks: { scaleY: [[0, 1], [0.5, 1.2], [1, 1]] },
    ears: ears([[0, -8], [0.5, -11], [1, -8]]),
    layers: [
      { part: "tear", x: 20, y: 57, w: 16, tracks: drift(0, 0.8, 0, 34) },
      { part: "tear", x: 64, y: 57, w: 16, tracks: drift(0.35, 1, 0, 30) },
    ],
  },
  {
    id: "angry", name: "Angry", duration: 600, loops: 5, pose: 0.5, eyes: "angry", mouth: "frown", blush: 0,
    body: { translateX: [[0, 0], [0.25, -2.2], [0.75, 2.2], [1, 0]] },
    ears: ears([[0, 10], [0.5, 14], [1, 10]]),
    layers: [
      { part: "flush", x: 0, y: 0, w: 100, rides: true, tracks: { opacity: [[0, 0.12], [0.5, 0.36], [1, 0.12]] } },
      { part: "vein", x: 68, y: 12, w: 23, rides: true, tracks: { scale: [[0, 0.8], [0.5, 1.25], [1, 0.8]] } },
      { part: "steam", x: -6, y: 16, w: 29, tracks: drift(0, 1, -3, -18, [0.5, 1.2], 0.9) },
      { part: "steam", x: 78, y: 22, w: 25, tracks: drift(0.4, 1, 3, -16, [0.5, 1.15], 0.9) },
    ],
  },
  {
    id: "wow", name: "Wow", duration: 1100, loops: 3, pose: 0.3, eyes: "wide", mouth: "o", blush: 0.3,
    body: {
      translateY: [[0, 0], [0.12, 3], [0.3, -12], [0.5, 0], [0.6, 2], [0.72, 0], [1, 0]],
      scaleY: [[0, 1], [0.12, 0.9], [0.3, 1.08], [0.5, 0.94], [0.62, 1.02], [0.72, 1], [1, 1]],
      scaleX: [[0, 1], [0.12, 1.08], [0.3, 0.95], [0.5, 1.05], [0.72, 1], [1, 1]],
    },
    eyeTracks: { scale: [[0, 1], [0.3, 1.22], [0.72, 1.06], [1, 1]] }, mouthTracks: { scale: [[0, 0.8], [0.3, 1.4], [1, 0.8]] },
    ears: ears([[0, 0], [0.3, 34], [0.55, -6], [0.72, 0], [1, 0]]),
    layers: [{ part: "exclaim", x: 76, y: -6, w: 26, tracks: { scale: [[0, 0], [0.2, 0], [0.34, 1.3], [0.46, 1], [0.85, 1], [1, 0]], rotate: still(12), opacity: [[0, 0], [0.2, 0], [0.3, 1], [0.85, 1], [1, 0]] } }],
  },
  {
    id: "sleepy", name: "Sleepy", duration: 2200, loops: 2, pose: 0.5, eyes: "closed", mouth: "tiny", blush: 0.45,
    body: { rotate: [[0, -4], [0.5, -7], [1, -4]], scale: [[0, 1], [0.5, 1.035], [1, 1]], translateY: [[0, 2], [0.5, 3.5], [1, 2]] },
    mouthTracks: { scale: [[0, 1], [0.5, 1.3], [1, 1]] },
    ears: ears([[0, -4], [0.5, -6], [1, -4]]),
    layers: [
      { part: "zzz", x: 64, y: 22, w: 15, tracks: drift(0, 0.6, 5, -12, [0.6, 1]) },
      { part: "zzz", x: 74, y: 6, w: 20, tracks: drift(0.25, 0.85, 5, -12, [0.6, 1]) },
      { part: "zzz", x: 82, y: -14, w: 26, tracks: drift(0.5, 1, 4, -10, [0.6, 1.05]) },
    ],
  },
  {
    id: "cool", name: "Cool", duration: 1600, loops: 2, pose: 0.6, eyes: "closed", mouth: "grin", blush: 0.2,
    body: { rotate: [[0, 0], [0.3, 0], [0.5, 6], [0.8, 6], [1, 0]], translateY: [[0, 0], [0.5, -1.5], [1, 0]] },
    ears: ears([[0, 0], [0.5, -5], [1, 0]]),
    layers: [
      { part: "glasses", x: 0, y: 0, w: 100, rides: true, tracks: { translateY: [[0, 0], [0.35, 0], [0.5, 3.5], [0.8, 3.5], [0.9, 0], [1, 0]] } },
      { part: "spark", x: 26, y: 42, w: 17, rides: true, tracks: { opacity: [[0, 0], [0.52, 0], [0.6, 1], [0.72, 0], [1, 0]], scale: [[0, 0.4], [0.52, 0.4], [0.6, 1.2], [0.72, 0.5], [1, 0.4]] } },
      { part: "spark", x: 82, y: 10, w: 17, tracks: { opacity: [[0, 0.9], [0.2, 0.1], [0.5, 0.1], [0.8, 0.9], [1, 0.9]], scale: [[0, 1], [0.2, 0.4], [0.5, 0.4], [0.8, 1], [1, 1]] } },
    ],
  },
  {
    id: "clap", name: "Clap", duration: 500, loops: 6, pose: 0.5, eyes: "happy", mouth: "laugh", blush: 0.6,
    body: { translateY: [[0, 0], [0.5, -2.5], [1, 0]] },
    mouthTracks: { scaleY: [[0, 0.9], [0.5, 1.1], [1, 0.9]] },
    ears: ears([[0, 0], [0.5, 6], [1, 0]]),
    layers: [
      { part: "paw", x: 22, y: 68, w: 24, rides: true, tracks: { translateX: [[0, -7], [0.5, 7.5], [1, -7]], rotate: [[0, -14], [0.5, 8], [1, -14]] } },
      { part: "paw", x: 54, y: 68, w: 24, flip: true, rides: true, tracks: { translateX: [[0, 7], [0.5, -7.5], [1, 7]], rotate: [[0, 14], [0.5, -8], [1, 14]] } },
      { part: "spark", x: 38, y: 54, w: 24, tracks: { scale: [[0, 0.2], [0.42, 0.2], [0.5, 1.3], [0.7, 0.6], [1, 0.2]], opacity: [[0, 0], [0.42, 0], [0.5, 1], [0.72, 0], [1, 0]] } },
      { part: "spark", x: 24, y: 52, w: 13, tracks: drift(0.5, 0.85, -12, -8) },
      { part: "spark", x: 63, y: 52, w: 13, tracks: drift(0.5, 0.85, 12, -8) },
    ],
  },
  {
    id: "kiss", name: "Kiss", duration: 1300, loops: 2, pose: 0.6, eyes: "wink", mouth: "kiss", blush: 0.75,
    body: { rotate: [[0, 0], [0.3, 7], [0.6, 7], [1, 0]], translateX: [[0, 0], [0.3, 3], [0.6, 3], [1, 0]] },
    mouthTracks: { scale: [[0, 1], [0.3, 1.35], [0.45, 1], [1, 1]] },
    ears: ears([[0, 0], [0.3, -7], [0.6, -4], [1, 0]]),
    layers: [{ part: "heart", x: 56, y: 56, w: 20, tracks: { ...drift(0.3, 1, 26, -44, [0.5, 1.7]), rotate: [[0, 0], [0.3, 0], [1, 18]] } }],
  },
  {
    id: "shy", name: "Shy", duration: 1500, loops: 2, pose: 0.5, eyes: "side", mouth: "tiny", blush: 0,
    body: { rotate: [[0, 0], [0.25, -4], [0.75, 4], [1, 0]], translateY: [[0, 1.5], [0.5, 3], [1, 1.5]] },
    ears: ears([[0, -10], [0.5, -14], [1, -10]]),
    layers: [
      { part: "blushBig", x: 0, y: 0, w: 100, rides: true, tracks: { opacity: [[0, 0.55], [0.5, 1], [1, 0.55]] } },
      { part: "paw", x: 15, y: 62, w: 24, rides: true, tracks: { translateY: [[0, 10], [0.3, 0], [0.8, 0], [1, 10]] } },
      { part: "paw", x: 61, y: 62, w: 24, flip: true, rides: true, tracks: { translateY: [[0, 10], [0.3, 0], [0.8, 0], [1, 10]] } },
      { part: "tear", x: 80, y: 26, w: 14, tracks: drift(0.3, 0.9, 0, 10) },
    ],
  },
  {
    id: "party", name: "Party", duration: 800, loops: 4, pose: 0.25, eyes: "happy", mouth: "laugh", blush: 0.6,
    body: { translateY: [[0, 0], [0.25, -7], [0.5, 0], [0.75, -3], [1, 0]], rotate: [[0, -6], [0.5, 6], [1, -6]] },
    ears: ears([[0, 0], [0.25, 16], [0.5, 0], [0.75, 8], [1, 0]]),
    layers: [
      { part: "hat", x: 0, y: 0, w: 100, origin: "51% 30%", rides: true, tracks: { rotate: [[0, -4], [0.5, 4], [1, -4]] } },
      ...CONFETTI.map((tint, i): Layer => ({
        part: "confetti", tint, x: [6, 24, 58, 86, 44, 72][i], y: [-2, -10, -12, 0, -16, -8][i], w: [12, 10, 12, 10, 9, 11][i],
        tracks: { ...drift([0, 0.2, 0.05, 0.35, 0.5, 0.1][i], 1, [-4, 3, -2, 4, 0, -3][i], 44), rotate: [[0, 0], [1, 360]] },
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
