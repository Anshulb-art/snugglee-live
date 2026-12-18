// Motion for the room emoticons, as plain numbers.
// A track is a list of [moment in the loop from 0 to 1, value]. One clock drives every
// track of an emoticon, so the whole figure can run on the phone's native animation thread.
export type Key = readonly [number, number];
export type Track = readonly Key[];
export type Channel = "translateX" | "translateY" | "scale" | "scaleX" | "scaleY" | "rotate" | "opacity";
export type Tracks = Partial<Record<Channel, Track>>;

/** The value a channel has when nothing moves it. */
export const REST: Record<Channel, number> = { translateX: 0, translateY: 0, scale: 1, scaleX: 1, scaleY: 1, rotate: 0, opacity: 1 };
export const CHANNELS = Object.keys(REST) as Channel[];

/** Value of a track at a moment of the loop. Straight lines between keys; the loop wraps. */
export function sample(track: Track, phase: number): number {
  const t = phase - Math.floor(phase);
  let before = track[0];
  for (const key of track) {
    if (key[0] > t) {
      const span = key[0] - before[0];
      return span <= 0 ? key[1] : before[1] + ((key[1] - before[1]) * (t - before[0])) / span;
    }
    before = key;
  }
  return before[1];
}

/** The two lists the native animation needs. */
export const ranges = (track: Track) => ({ inputRange: track.map((key) => key[0]), outputRange: track.map((key) => key[1]) });

/** What is wrong with a track, in words. An empty list means it is safe to play. */
export function trackProblems(track: Track): string[] {
  const out: string[] = [];
  if (track.length < 2) out.push("needs at least two keys");
  if (track[0]?.[0] !== 0) out.push("must start at 0");
  if (track[track.length - 1]?.[0] !== 1) out.push("must end at 1");
  for (let i = 1; i < track.length; i++) if (!(track[i][0] > track[i - 1][0])) out.push(`key ${i} does not move forward in time`);
  if (track.some((key) => !Number.isFinite(key[0]) || !Number.isFinite(key[1]))) out.push("has a value that is not a number");
  return out;
}
