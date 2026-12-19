import { useEffect, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";

export type Quality = "standard" | "high" | "ultra";
export type Preferences = {
  quality: "auto" | Quality;
  wifiOnly: boolean;
  dataSaver: boolean;
  entrances: boolean;
  gifts: boolean;
  roomMotion: boolean;
};
const defaults: Preferences = {
  quality: "auto", wifiOnly: true, dataSaver: false,
  entrances: true, gifts: true, roomMotion: true,
};
const key = "snugglee.media.v1";
let current = defaults;
let ready: Promise<Preferences> | undefined;
let writes = Promise.resolve();
const subscribers = new Set<() => void>();
function store() {
  return (require("@react-native-async-storage/async-storage") as typeof import("@react-native-async-storage/async-storage")).default;
}
function update(value: Preferences) {
  current = value;
  for (const listener of subscribers) listener();
}
function parse(input: unknown): Preferences {
  const values = { ...defaults };
  if (typeof input !== "object" || input === null) return values;
  for (const k of Object.keys(defaults) as (keyof Preferences)[]) {
    const value = (input as Record<string, unknown>)[k];
    if (k === "quality") {
      if (value === "auto" || value === "standard" || value === "high" || value === "ultra") values.quality = value;
    } else if (typeof value === "boolean") values[k] = value;
  }
  return values;
}
export function readPreferences(): Promise<Preferences> {
  ready ??= (async () => {
    try {
      const raw = await store().getItem(key);
      if (raw) update(parse(JSON.parse(raw)));
    } catch {
      // Do not spend data when we cannot recover the user's policy.
      update({ ...defaults, dataSaver: true });
    }
    return current;
  })();
  return ready.then(() => current);
}
export function subscribePreferences(listener: () => void) {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
}
export function setCosmeticPreference<K extends keyof Preferences>(name: K, value: Preferences[K]) {
  const pending = writes.then(async () => {
    const prefs = await readPreferences();
    const next = parse({ ...prefs, [name]: value });
    await store().setItem(key, JSON.stringify(next));
    update(next);
  });
  writes = pending.catch(() => {});
  return pending;
}
const idle = () => () => {};
export function useCosmeticPreferences(enabled = true) {
  useEffect(() => { if (enabled) void readPreferences(); }, [enabled]);
  return useSyncExternalStore(enabled ? subscribePreferences : idle, () => enabled ? current : defaults);
}

export function resolveQuality(p: Preferences, bytes: number | null, reduced: boolean): Quality {
  if (reduced) return "standard";
  if (p.quality !== "auto") return p.quality;
  // Conservative starting tiers. Voice has priority over simultaneous decoration.
  if (!bytes || bytes < 3_800_000_000) return "standard";
  return bytes >= 7_500_000_000 ? "ultra" : "high";
}
let deviceBytes: number | null | undefined;
function memoryClass() {
  if (deviceBytes !== undefined) return deviceBytes;
  try { deviceBytes = (require("expo-device") as typeof import("expo-device")).totalMemory; }
  catch { deviceBytes = null; }
  return deviceBytes;
}
export function useEffectQuality(enabled = true): Quality {
  const prefs = useCosmeticPreferences(enabled);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let active = true, changed = false;
    const sub = AccessibilityInfo?.addEventListener?.("reduceMotionChanged", v => { changed = true; if (active) setReduced(v); });
    void AccessibilityInfo?.isReduceMotionEnabled?.().then(v => {
      if (active && !changed) setReduced(v);
    }).catch(() => {});
    return () => { active = false; sub?.remove(); };
  }, [enabled]);
  return enabled ? resolveQuality(prefs, memoryClass(), reduced) : "standard";
}
