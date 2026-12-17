import { useThemeStyles, type AppPalette } from "../theme/appearance";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useIsFocused } from "@react-navigation/native";
import { MediaPlayer, PhotoViewer } from "./MediaPlayer";
import { Pause, Play, RefreshCw, Video } from "./VoiceIcons";

type Props = {
  kind: "audio" | "image" | "video";
  name?: string | null;
  bytes?: number | null;
  durationMs?: number | null;
  peaks?: string | null;
  uri?: string;
  active: boolean;
  onActivate: () => void;
  onRetry?: () => void;
};
const peach = "#FFA98E";

export function mediaSize(bytes?: number | null) {
  if (!bytes) return "";
  return bytes < 1048576
    ? Math.max(1, Math.round(bytes / 1024)) + " KB"
    : (bytes / 1048576).toFixed(1) + " MB";
}
function clock(seconds: number) {
  const ticks = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return Math.floor(ticks / 60) + ":" + String(ticks % 60).padStart(2, "0");
}

function Reload({ retry }: { retry?: () => void }) {
  const s = useThemeStyles(buildStyles);

  return (
    <Pressable
      accessibilityRole="button"
      disabled={!retry}
      accessibilityLabel="Reload attachment"
      style={s.row}
      onPress={retry}
    >
      <RefreshCw color={peach} size={22} />
      <Text style={s.main}>{retry ? "Tap to reload" : "Media unavailable"}</Text>
    </Pressable>
  );
}

// Instantiate a native audio player only after a tap. One tile in the
// conversation owns playback. Changing tiles releases the earlier player.
function Playback({ uri, onRetry }: { uri: string; onRetry?: () => void }) {
  const s = useThemeStyles(buildStyles);

  const player = useAudioPlayer(uri, { keepAudioSessionActive: true, updateInterval: 200 });
  const state = useAudioPlayerStatus(player);
  const focused = useIsFocused();
  const [failed, setFailed] = useState(false);
  const [rate, setRate] = useState(1);
  const [width, setWidth] = useState(0);
  const started = useRef(false);
  // A replay seek can resolve after blur, a tile change or an error. Each
  // transition invalidates outstanding work, even if the screen refocuses.
  const epoch = useRef(0);
  const replaying = useRef(false);
  const unavailable = !!state.error || failed;
  useEffect(() => {
    return () => {
      epoch.current++;
      replaying.current = false;
    };
  }, [focused, unavailable, player]);
  useEffect(() => {
    if (!focused || unavailable) {
      started.current = true;
      try {
        player.pause();
      } catch {
        /* The native player may already be gone. */
      }
    } else if (!started.current && state.isLoaded) {
      started.current = true;
      try {
        player.play();
      } catch {
        setFailed(true);
      }
    }
  }, [focused, unavailable, player, state.isLoaded]);
  useEffect(() => {
    if (!focused || unavailable || state.isLoaded) return;
    const timeout = setTimeout(() => setFailed(true), 15000);
    return () => clearTimeout(timeout);
  }, [focused, unavailable, state.isLoaded]);

  const total = Number.isFinite(state.duration) ? Math.max(0, state.duration) : 0;
  const current = Number.isFinite(state.currentTime) ? Math.max(0, state.currentTime) : 0;
  const fraction = Math.min(1, total ? current / total : 0);
  async function toggle() {
    if (!focused || replaying.current || unavailable) return;
    const generation = epoch.current;
    try {
      if (state.playing) {
        player.pause();
        return;
      }
      if (state.didJustFinish || (total > 0 && current >= total - 0.04)) {
        replaying.current = true;
        await player.seekTo(0);
      }
      if (generation === epoch.current) player.play();
    } catch {
      if (generation === epoch.current) setFailed(true);
    } finally {
      if (generation === epoch.current) replaying.current = false;
    }
  }
  async function seek(t: number) {
    if (!focused || !total || !state.isLoaded || !Number.isFinite(t)) return;
    const generation = epoch.current;
    try {
      await player.seekTo(Math.min(total, Math.max(0, t)));
    } catch {
      if (generation === epoch.current) setFailed(true);
    }
  }
  if (unavailable) return <Reload retry={onRetry} />;
  return (
    <View style={s.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={state.playing ? "Pause audio" : "Play audio"}
        style={s.play}
        disabled={!state.isLoaded}
        onPress={() => void toggle()}
      >
        {!state.isLoaded || state.isBuffering ? (
          <ActivityIndicator color="#361E1C" />
        ) : state.playing ? (
          <Pause color="#361E1C" size={19} />
        ) : (
          <Play color="#361E1C" size={19} />
        )}
      </Pressable>
      <Pressable
        style={s.track}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onPress={(e) => {
          if (width) void seek((total * e.nativeEvent.locationX) / width);
        }}
        accessibilityRole="adjustable"
        accessibilityLabel="Playback position"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(100 * fraction) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          void seek(current + (e.nativeEvent.actionName === "increment" ? 5 : -5))
        }
      >
        <View pointerEvents="none" style={s.rail}>
          <View style={[s.progress, { width: (fraction * 100 + "%") as `${number}%` }]} />
        </View>
        <Text pointerEvents="none" style={s.duration}>
          {clock(state.currentTime)} / {clock(total)}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={"Playback speed " + rate + " times"}
        style={s.speed}
        disabled={!state.isLoaded}
        onPress={() => {
          const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
          try {
            player.setPlaybackRate(next);
            setRate(next);
          } catch {
            setFailed(true);
          }
        }}
      >
        <Text style={s.rate}>{rate}×</Text>
      </Pressable>
    </View>
  );
}

export function ChatAttachment({
  kind,
  name,
  bytes,
  uri,
  active,
  onActivate,
  onRetry,
  peaks,
  durationMs,
}: Props) {
  const s = useThemeStyles(buildStyles);

  if (uri === undefined)
    return (
      <View style={s.row}>
        <ActivityIndicator color={peach} />
        <Text style={s.meta}>Loading media…</Text>
      </View>
    );
  if (!uri) return <Reload retry={onRetry} />;
  if (kind === "image") return <PhotoViewer uri={uri} onRetry={onRetry} />;
  const isVideo = kind === "video";
  if (active)
    return isVideo ? (
      <MediaPlayer key={uri} uri={uri} startRequested onRetry={onRetry} />
    ) : (
      <Playback key={uri} uri={uri} onRetry={onRetry} />
    );
  const label = isVideo ? "Video" : /^voice[ _-]?note/i.test(name || "") ? "Voice note" : "Audio";
  const seconds =
    label === "Voice note" && durationMs && durationMs >= 1000 && durationMs <= 120000
      ? Math.floor(durationMs / 1000)
      : 0;
  const waveform = seconds && peaks && /^[0-9a-f]{24}$/.test(peaks) ? peaks : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={"Play " + label.toLowerCase()}
      accessibilityHint={seconds ? seconds + (seconds === 1 ? " second" : " seconds") : undefined}
      style={({ pressed }) => [s.row, { opacity: pressed ? 0.7 : 1 }]}
      onPress={onActivate}
    >
      <View style={s.play}>
        <Play size={19} color="#381D1A" />
      </View>
      <View style={{ flex: 1 }}>
        {waveform ? (
          <View style={s.wave} importantForAccessibility="no-hide-descendants">
            {Array.from(waveform, (peak, i) => (
              <View key={i} style={[s.peak, { height: 3 + parseInt(peak, 16) * 1.4 }]} />
            ))}
          </View>
        ) : (
          <Text style={s.main}>{label}</Text>
        )}
        {seconds ? (
          <Text style={s.meta}>
            {clock(seconds)}
            {waveform ? "  ·  Voice note" : ""}
          </Text>
        ) : (
          !!bytes && <Text style={s.meta}>{mediaSize(bytes)}</Text>
        )}
      </View>
      {isVideo ? <Video color={peach} size={26} /> : null}
    </Pressable>
  );
}

const buildStyles = ({ colors: palette }: AppPalette) => StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    padding: 7,
    minHeight: 58,
    borderRadius: 17,
    backgroundColor: palette.raised,
  },
  main: { fontSize: 15, fontWeight: "600", color: palette.text, flexShrink: 1 },
  wave: {
    flexDirection: "row",
    height: 25,
    alignItems: "center",
    justifyContent: "space-between",
    marginRight: 5,
  },
  peak: { width: "2.2%", maxWidth: 4, borderRadius: 3, backgroundColor: palette.accent },
  meta: { fontSize: 12, color: palette.muted, marginTop: 2 },
  play: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: peach,
  },
  track: { flex: 1, minHeight: 46, justifyContent: "center", gap: 7 },
  rail: { height: 5, borderRadius: 3, backgroundColor: palette.line, overflow: "hidden" },
  progress: { backgroundColor: palette.accent, height: 5, borderRadius: 3 },
  duration: { fontSize: 11, color: palette.text, fontVariant: ["tabular-nums"] },
  speed: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  rate: { fontSize: 13, fontWeight: "700", color: palette.accent },
});
