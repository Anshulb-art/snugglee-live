import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { colors as originalTokens } from "./tokens";
import { clean as originalClean } from "./clean";

export type AppearanceMode = "system" | "dark" | "light";
const storageKey = "snugglee.appearance.v1";

function palette(dark: boolean) {
  const colors = dark
    ? {
        background: "#000000",
        surface: "#141419",
        raised: "#23232C",
        text: "#FFF9F2",
        muted: "#B5B5C4",
        line: "#33343E",
        accent: "#FF977F",
        onAccent: "#301815",
        tint: "#40282A",
        gold: "#EFCA88",
        violet: "#C2AFFF",
        lilac: "#302945",
      }
    : {
        background: "#FFFFFF",
        surface: "#F8F8FB",
        raised: "#EFEEF4",
        text: "#1E1C28",
        muted: "#605F71",
        line: "#E2E0E9",
        accent: "#AD3925",
        onAccent: "#FFFFFF",
        tint: "#FFEBE5",
        gold: "#895510",
        violet: "#6342C8",
        lilac: "#EEE9FF",
      };
  const clean = {
    ...originalClean,
    bg: colors.background,
    card: colors.surface,
    cardSoft: colors.raised,
    line: colors.line,
    text: colors.text,
    text2: colors.muted,
    text3: colors.muted,
    purple: "#6744CE",
    purple2: colors.violet,
    purpleSoft: colors.lilac,
    ...(dark
      ? {
          cyanSoft: "#18363F",
          goldSoft: "#3B3020",
          pinkSoft: "#3F2532",
          greenSoft: "#14352C",
          redSoft: "#3D2329",
        }
      : {}),
  };
  const tokens = {
    ...originalTokens,
    bg: colors.background,
    bgElevated: colors.raised,
    surface: colors.surface,
    surface2: colors.raised,
    surface3: colors.line,
    text: colors.text,
    text2: colors.muted,
    text3: colors.muted,
    border: colors.line,
    borderSoft: colors.line,
    primary2: colors.violet,
    gold: colors.gold,
    ...(dark
      ? {}
      : {
          primary: "#6446BB",
          cyan: "#126E79",
          red: "#AB3042",
          green: "#196B53",
          white05: "#00000008",
          white08: "#00000010",
          white12: "#00000018",
        }),
  };
  const profile = {
    bg: colors.background,
    surface: colors.surface,
    soft: colors.raised,
    line: colors.line,
    text: colors.text,
    muted: colors.muted,
    subtle: colors.muted,
    accent: colors.violet,
    gold: colors.gold,
  };
  return { dark, colors, clean, tokens, profile };
}

const black = palette(true);
const white = palette(false);
export type AppPalette = ReturnType<typeof palette>;
export function resolveTheme(mode: AppearanceMode, phone: string | null | undefined) {
  return mode === "dark" || (mode === "system" && phone === "dark") ? black : white;
}

const Theme = createContext(white);
const Choice = createContext<{
  mode: AppearanceMode;
  setMode: (next: AppearanceMode) => void;
  failed: boolean;
}>({ mode: "system", setMode: () => {}, failed: false });

export const useAppTheme = () => useContext(Theme);
export const useAppearanceMode = () => useContext(Choice);

// A screen can have many independent consumers of one stylesheet. Build
// each appearance only once and keep styles stable while React rerenders.
const sheets = new WeakMap<object, WeakMap<AppPalette, unknown>>();
export function useThemeStyles<T extends object>(build: (palette: AppPalette) => T): T {
  const appearance = useAppTheme();
  let pair = sheets.get(build);
  if (!pair) {
    pair = new WeakMap();
    sheets.set(build, pair);
  }
  if (!pair.has(appearance)) pair.set(appearance, build(appearance));
  return pair.get(appearance) as T;
}

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const [mode, change] = useState<AppearanceMode>("system");
  const [failed, setFailed] = useState(false);
  const choice = useRef(0);
  const pending = useRef(Promise.resolve());
  const phone = useColorScheme();
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKey)
      .then((value) => {
        // A slow read must never undo a selection the user just made.
        if (active && !choice.current && (value === "dark" || value === "light")) change(value);
      })
      .catch(() => {
        if (active && !choice.current) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const setMode = useCallback((next: AppearanceMode) => {
    const version = ++choice.current;
    change(next);
    setFailed(false);
    // Serialize writes so rapid changes survive a cold restart in the same order.
    pending.current = pending.current
      .then(() => AsyncStorage.setItem(storageKey, next))
      .catch(() => {
        if (choice.current === version) setFailed(true);
      });
  }, []);
  const settings = useMemo(() => ({ mode, setMode, failed }), [mode, setMode, failed]);
  return (
    <Choice.Provider value={settings}>
      <Theme.Provider value={resolveTheme(mode, phone)}>{children}</Theme.Provider>
    </Choice.Provider>
  );
}
