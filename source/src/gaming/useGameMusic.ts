import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import type { GameKey } from "./catalog";

const tracks = {
  carrom: require("../../assets/game-music/carrom.m4a"),
  draw: require("../../assets/game-music/draw.m4a"),
  spy: require("../../assets/game-music/spy.m4a"),
  ludo: require("../../assets/game-music/ludo.m4a"),
  snakes: require("../../assets/game-music/snakes.m4a"),
  dominoes: require("../../assets/game-music/dominoes.m4a"),
  checkers: require("../../assets/game-music/checkers.m4a"),
  mancala: require("../../assets/game-music/mancala.m4a"),
  memory: require("../../assets/game-music/memory.m4a"),
  seabattle: require("../../assets/game-music/seabattle.m4a"),
  crazy8: require("../../assets/game-music/crazy8.m4a"),
  hearts: require("../../assets/game-music/hearts.m4a"),
  spades: require("../../assets/game-music/spades.m4a"),
  dice: require("../../assets/game-music/dice.m4a"),
  fruit: require("../../assets/game-music/fruit.m4a"),
  greedy: require("../../assets/game-music/greedy.m4a"),
  roulette: require("../../assets/game-music/roulette.m4a"),
  mines: require("../../assets/game-music/mines.m4a"),
  chess: require("../../assets/game-music/chess.m4a"),
  jackaroo: require("../../assets/game-music/jackaroo.m4a"),
  connect4: require("../../assets/game-music/connect4.m4a"),
  reversi: require("../../assets/game-music/reversi.m4a"),
  dots: require("../../assets/game-music/dots.m4a"),
  tictactoe: require("../../assets/game-music/tictactoe.m4a"),
  quiz: require("../../assets/game-music/quiz.m4a"),
  truth: require("../../assets/game-music/truth.m4a"),
  pool: require("../../assets/game-music/pool.m4a"),
};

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
  const needsReload = useRef(false);
  // Expo's default iOS pause/finish path deactivates AVAudioSession without
  // knowing about Agora. This player owns its transport, not that shared
  // session. Keep this option constant: changing it recreates the native player.
  const player = useAudioPlayer(key ? tracks[key] : null, {
    updateInterval: 1000,
    keepAudioSessionActive: true,
  });
  const ready = key !== null && preference.key === key && preference.ready;
  const enabled = ready && preference.enabled;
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
    needsReload.current = false;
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
    let listening = true;
    const subscription = player.addListener?.("playbackStatusUpdate", (status) => {
      if (!listening || !mounted.current) return;
      if (status.error) { needsReload.current = true; setPlaybackError("Music could not play. Turn it off and on to retry."); }
      // Paused/loading events with a null error are not recovery. Only native
      // confirmation of playback clears an earlier transport/decode failure.
      else if (status.playing) { needsReload.current = false; setPlaybackError(null); }
    });
    return () => { listening = false; subscription?.remove(); };
  }, [player]);

  useEffect(() => {
    try {
      player.loop = true;
      player.volume = playbackVolume;
      if (key && enabled && active && foreground) player.play();
      else player.pause();
    } catch {
      needsReload.current = true;
      setPlaybackError("Music could not play. Turn it off and on to retry.");
    }
  }, [player, key, enabled, active, foreground, playbackVolume]);

  const toggle = useCallback(() => {
    if (!key) return;
    // Use the ref rather than a render closure: two rapid presses cancel out,
    // and a late hydration response cannot undo an explicit choice.
    generation.current += 1;
    const current = choice.current.key === key ? choice.current.enabled : false;
    const next = { key, enabled: !current, ready: true };
    // A failed native decoder may need a fresh source rather than another
    // play command. Replace this player's asset only; leave voice routing alone.
    if (next.enabled && needsReload.current) {
      try { player.replace(tracks[key]); needsReload.current = false; }
      catch { setPlaybackError("Music could not play. Turn it off and on to retry."); return; }
    }
    choice.current = next;
    setPreference(next);
    setPlaybackError(null);
    setStorageError(null);
    void persist(key, next.enabled).catch(() => {
      if (mounted.current && choice.current.key === key) setStorageError("Music works for this visit; the preference could not be saved.");
    });
  }, [key, player]);

  // useAudioPlayer releases its native player on unmount. A later cleanup must
  // not call pause on that released object. Never change the global audio mode:
  // the live-room voice session owns recording permissions and audio routing.
  return { enabled, ready, toggle, error: playbackError || storageError, volume: playbackVolume };
}
