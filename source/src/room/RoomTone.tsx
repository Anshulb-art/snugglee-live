import React, { createContext, useContext } from "react";
import { getBuiltinThemeFromUrl, getRoomThemeKey, roomLook, type LiveThemeKey } from "./roomThemes";

type ToneKey = LiveThemeKey | "quiet" | "photo";

// Sample the shaded part of the scene for controls and its brightest detail for focus.
// Avoid sampling remote photos. Legibility must not depend on network or image brightness.
const materials = {
  pavilion: ["#052331", "#11484F", "#F4D597"],
  peachfm: ["#311C18", "#623623", "#FFBE89"],
  slipstream: ["#080F2B", "#172E66", "#C4FC4B"],
  lantern: ["#1B1428", "#492B44", "#FFDC9D"],
  skyloft: ["#190D21", "#4A223C", "#FFD18B"],
  library: ["#25110A", "#57260F", "#FFCE76"],
  coast: ["#031826", "#104658", "#84EBDD"],
  arcade: ["#140625", "#44205F", "#FF9BD9"],
  phoenix: ["#0B1020", "#382339", "#FFD081"],
  royal: ["#100F0C", "#372A19", "#F8CC77"],
  jade: ["#031B16", "#10453C", "#E9D396"],
  obsidian: ["#0E0C0B", "#30261A", "#E8BD72"],
  rose: ["#230D19", "#552439", "#FFBDAC"],
  velvet: ["#1C0C20", "#4B1D42", "#FFABD5"],
  desert: ["#171220", "#493036", "#FDC686"],
  sunset: ["#260E20", "#532342", "#FFB896"],
  ocean: ["#031B2A", "#0A4057", "#68E7EC"],
  forest: ["#061A14", "#1B4234", "#A5E7A8"],
  cyber: ["#021316", "#08373C", "#52F3E1"],
  neon: ["#080C26", "#272058", "#69F5FF"],
  ember: ["#1B0E09", "#4B2118", "#FFB472"],
  moon: ["#0B1123", "#263355", "#C6D9FF"],
  ice: ["#041824", "#0D3852", "#99E8FF"],
  sakura: ["#220D1C", "#53213D", "#FFBCD9"],
  lavender: ["#17132D", "#362D5C", "#D1BDFF"],
  midnight: ["#071123", "#1D2D52", "#AFBBFF"],
  aurora: ["#071522", "#163A48", "#87E9E0"],
  nebula: ["#100D2A", "#322155", "#C9A6FF"],
  starlight: ["#070C18", "#1D263E", "#CBDCFF"],
  quiet: ["#0C111C", "#242F43", "#D2DEED"],
  photo: ["#0C0F16", "#272C36", "#F6E2C0"],
} as const satisfies Record<ToneKey, readonly [string, string, string]>;

function mix(a: string, b: string, weight: number) {
  return (
    "#" +
    [1, 3, 5]
      .map((i) => {
        const x = parseInt(a.slice(i, i + 2), 16);
        const y = parseInt(b.slice(i, i + 2), 16);
        return Math.round(x + (y - x) * weight)
          .toString(16)
          .padStart(2, "0")
          .toUpperCase();
      })
      .join("")
  );
}
function material(key: ToneKey) {
  const [base, panel, accent] = materials[key];
  const text = mix(accent, "#FFFFFF", 0.93);
  return Object.freeze({
    key,
    base,
    panel,
    accent,
    text,
    lift: mix(panel, accent, 0.12),
    light: mix(accent, "#FFFFFF", 0.6),
    muted: mix(text, panel, 0.19),
    edge: accent + "45",
    talk: mix("#70F5C2", accent, 0.19),
    onAccent: base,
  });
}
type Tone = ReturnType<typeof material>;
const tones = new Map((Object.keys(materials) as ToneKey[]).map((key) => [key, material(key)]));

export function getRoomTone(themeKey?: string, url?: string | null, quiet = false, styleKey?: unknown): Tone {
  // A stored host choice survives a background change. Older servers provide
  // only the scene, so they keep their original, scene-derived colors.
  const selected = roomLook(styleKey);
  if (!quiet && selected) return tones.get(selected.scene)!;
  const key = quiet
    ? "quiet"
    : url && !getBuiltinThemeFromUrl(url)
      ? "photo"
      : getRoomThemeKey(themeKey, url);
  return tones.get(key)!;
}
const Context = createContext<Tone>(getRoomTone());
export const RoomToneProvider = Context.Provider;
export const useRoomTone = () => useContext(Context);
