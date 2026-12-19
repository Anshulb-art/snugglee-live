import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import { useCosmeticPack } from "../cosmetics/useCosmeticPack";
import type { GameKey } from "./catalog";

type MusicKey = GameKey | "quiz" | "truth" | "pool";
type Preference = { key: MusicKey | null; enabled: boolean; ready: boolean };
export type GameMusicOptions = {
  /** Local listening volume, independent of microphone capture. */
  volume?: number;
  /** Lower the soundtrack while game voice is enabled. Does not mute voice. */
  voiceActive?: boolean;
};
const legacyStorageKey = "snugglee.gameMusic.v1";
const storageKey = (key: MusicKey) => `snugglee.gameMusic.v2.${key}`;

// Serialize writes across mounts so a slow "on" write cannot overwrite a later
// "off" selection. This queue contains preferences only, never audio resources.
let writes: Promise<unknown> = Promise.resolve();
function persist(key: MusicKey, enabled: boolean) {
  writes = writes.catch(() => {}).then(() =>
    AsyncStorage.setItem(storageKey(key), enabled ? "on" : "off"),
  );
  return writes;
}

export function useGameMusic(
  key: MusicKey | null,
  active: boolean,
  { volume = 0.12, voiceActive = false }: GameMusicOptions = {},
) {
  const [preference, setPreference] = useState<Preference>({ key: null, enabled: false, ready: false });
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const choice = useRef(preference);
  const generation = useRef(0);
  const mounted = useRef(true);
  const loadedUri = useRef<string | null>(null);
  const ready = key !== null && preference.key === key && preference.ready;
  const enabled = ready && preference.enabled;
  const request = key && enabled && active && foreground ? `music/${key}` : null;
  const { uris, status, invalidate } = useCosmeticPack(request);
  const uri = request && status === "ready" ? uris?.[0] : null;
  const unavailable = request && status === "fallback"
    ? "Soundtrack unavailable. Check your connection and download preferences."
    : null;
  // Expo's default iOS pause/finish path deactivates AVAudioSession without
  // knowing about Agora. This player owns its transport, not that shared
  // session. Keep this option constant: changing it recreates the native player.
  const player = useAudioPlayer(null, {
    updateInterval: 1000,
    keepAudioSessionActive: true,
  });
  const safeVolume = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.12;
  const playbackVolume = safeVolume * (voiceActive ? 0.4 : 1);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const version = ++generation.current;
    const initial = { key, enabled: false, ready: false };
    choice.current = initial;
    setPreference(initial);
    setPlaybackError(null);
    setStorageError(null);
    loadedUri.current = null;
    if (!key) return;
    void (async () => {
      let saved: string | null = null;
      try {
        // Wait for previous choices to settle before reopening this game.
        await writes.catch(() => {});
        saved = await AsyncStorage.getItem(storageKey(key));
        if (saved === null || saved === undefined) saved = await AsyncStorage.getItem(legacyStorageKey);
      } catch { /* Storage unavailable: music stays opt-in for this visit. */ }
      if (!mounted.current || version !== generation.current) return;
      const next = { key, enabled: saved === "on", ready: true };
      choice.current = next;
      setPreference(next);
    })();
    return () => { generation.current += 1; };
  }, [key]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setForeground(state === "active"));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    // Read only errors from the native event stream. Playback progress must not
    // rerender the entire game board every second.
    if (!uri) return;
    let listening = true;
    const subscription = player.addListener?.("playbackStatusUpdate", (event) => {
      if (!listening || !mounted.current) return;
      if (event.error && loadedUri.current === uri) {
        loadedUri.current = null;
        setPlaybackError("Music could not play. Turn it off and on to retry.");
        invalidate();
      }
      // Paused/loading events with a null error are not recovery. Only native
      // confirmation of playback clears an earlier transport/decode failure.
      else if (event.playing) setPlaybackError(null);
    });
    return () => { listening = false; subscription?.remove(); };
  }, [player, uri, invalidate]);

  useEffect(() => {
    try {
      player.loop = true;
      player.volume = playbackVolume;
      if (!uri) {
        player.pause();
        return;
      }
      // Replace only after a verified local copy is ready. Keep the same native
      // player when ducking volume or returning from the background.
      if (loadedUri.current !== uri) {
        loadedUri.current = uri;
        player.replace(uri);
      }
      player.play();
    } catch {
      loadedUri.current = null;
      setPlaybackError("Music could not play. Turn it off and on to retry.");
    }
  }, [player, uri, playbackVolume]);

  const toggle = useCallback(() => {
    if (!key) return;
    // Use the ref rather than a render closure: two rapid presses cancel out,
    // and a late hydration response cannot undo an explicit choice.
    generation.current += 1;
    const current = choice.current.key === key ? choice.current.enabled : false;
    const next = { key, enabled: !current, ready: true };
    choice.current = next;
    setPreference(next);
    setPlaybackError(null);
    setStorageError(null);
    void persist(key, next.enabled).catch(() => {
      if (mounted.current && choice.current.key === key) setStorageError("Music works for this visit; the preference could not be saved.");
    });
  }, [key]);

  // useAudioPlayer releases its native player on unmount. A later cleanup must
  // not call pause on that released object. Never change the global audio mode:
  // the live-room voice session owns recording permissions and audio routing.
  return { enabled, ready, toggle, error: playbackError || storageError || unavailable, volume: playbackVolume };
}
