import React, { createContext, memo, useContext, useId } from "react";
import Svg, { Defs, G, LinearGradient, Path, Stop } from "react-native-svg";
import { poolCueStyle, type PoolCueStyle } from "./poolCues";

/** How the pool table learns which cue each player holds and how to open the shop. */
export type PoolCueAccess = {
  /** The SKU a player has equipped, once it has been loaded. */
  cueOf: (userId: string | undefined) => string | undefined;
  /** Ask for these players' cues. Safe to call on every render. */
  watch: (userIds: string[]) => void;
  /** Opens the cue shop. Absent where there is none, such as in tests. */
  open?: () => void;
};
// Without a provider every player simply holds the house cue.
export const PoolCueContext = createContext<PoolCueAccess>({ cueOf: () => undefined, watch: () => {} });
export const usePoolCues = () => useContext(PoolCueContext);

/**
 * A cue lying along the x axis with its tip at `tip` and its butt `length` to
 * the left. Drawn inside an existing Svg, so the table can rotate it to the aim.
 */
export function PoolCueArt({ cue, tip, length, id, scale = 1 }: { cue: PoolCueStyle; tip: number; length: number; id: string; scale?: number }) {
  // t runs from 0 at the tip to 1 at the butt; the cue thickens along the way.
  const at = (t: number) => tip - length * t,
    half = (t: number) => (4.2 + 4.6 * t) * scale;
  const band = (a: number, b: number) => `M${at(a)} ${-half(a)}L${at(b)} ${-half(b)}V${half(b)}L${at(a)} ${half(a)}Z`;
  const marks: string[] = [];
  if (cue.pattern === "points") {
    marks.push(`M${at(0.72)} ${-half(0.72) * 0.92}L${at(0.535)} 0L${at(0.72)} ${half(0.72) * 0.92}Z`);
  } else if (cue.pattern === "bands") {
    for (const t of [0.55, 0.6, 0.65, 0.7]) marks.push(band(t, t + 0.012));
  } else if (cue.pattern === "stripes") {
    for (const t of [0.53, 0.575, 0.62, 0.665])
      marks.push(`M${at(t)} ${-half(t)}L${at(t + 0.02)} ${-half(t + 0.02)}L${at(t + 0.05)} ${half(t + 0.05)}L${at(t + 0.03)} ${half(t + 0.03)}Z`);
  } else if (cue.pattern === "diamonds") {
    for (const t of [0.56, 0.62, 0.68])
      marks.push(`M${at(t - 0.024)} 0L${at(t)} ${-half(t) * 0.78}L${at(t + 0.024)} 0L${at(t)} ${half(t) * 0.78}Z`);
  }
  const grip = [0.76, 0.79, 0.82, 0.85, 0.88].map((t) => `M${at(t)} ${-half(t)}V${half(t)}`).join("");
  return (
    <G>
      <Defs>
        <LinearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={cue.shaft[1]} /><Stop offset="0.3" stopColor={cue.shaft[0]} /><Stop offset="1" stopColor={cue.shaft[1]} />
        </LinearGradient>
        <LinearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={cue.butt[1]} /><Stop offset="0.3" stopColor={cue.butt[0]} /><Stop offset="1" stopColor={cue.butt[1]} />
        </LinearGradient>
      </Defs>
      <Path d={band(0.06, 0.5)} fill={`url(#${id}s)`} />
      <Path d={band(0.515, 0.72) + band(0.912, 0.985)} fill={`url(#${id}b)`} />
      {marks.length ? <Path d={marks.join("")} fill={cue.accent} /> : null}
      <Path d={band(0.732, 0.9)} fill={cue.wrap} />
      <Path d={grip} stroke={cue.rings} strokeWidth={0.8 * scale} opacity={0.28} fill="none" />
      <Path d={band(0.5, 0.515) + band(0.72, 0.732) + band(0.9, 0.912)} fill={cue.rings} />
      <Path d={band(0.022, 0.06)} fill="#F7F3E8" />
      <Path d={band(0, 0.022)} fill={cue.tip} />
      <Path d={band(0.985, 1)} fill="#17130F" />
      <Path d={`M${at(0.06)} ${-half(0.06) * 0.4}L${at(0.985)} ${-half(0.985) * 0.4}`} stroke="#FFFFFF" strokeWidth={1.1 * scale} opacity={0.3} fill="none" />
      <Path d={band(0, 1)} fill="none" stroke="#1E1610" strokeWidth={1 * scale} opacity={0.75} strokeLinejoin="round" />
    </G>
  );
}

/** A cue on its own, for the shop and the player cards. */
export const PoolCuePreview = memo(function PoolCuePreview({ sku, height = 16 }: { sku?: string | null; height?: number }) {
  const id = `cue${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <Svg width="100%" height={height} viewBox="0 0 330 22" preserveAspectRatio="xMidYMid meet" accessible={false}>
      <G transform="translate(0 11)"><PoolCueArt cue={poolCueStyle(sku)} tip={326} length={320} id={id} /></G>
    </Svg>
  );
});
