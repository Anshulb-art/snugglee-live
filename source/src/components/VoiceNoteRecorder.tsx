import { useAppTheme, useThemeStyles, type AppPalette } from "../theme/appearance";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useIsFocused } from "@react-navigation/native";
import {
  AudioModule,
  RecordingPresets,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  type AudioRecorder,
  type RecordingStatus,
} from "expo-audio";
import { File } from "expo-file-system";
import { Square, Trash2, Send, Mic, Pause, Play, RefreshCw, X } from "./VoiceIcons";
import { useLiveRoom } from "../room/LiveRoomProvider";
import { useGameVoiceAudioActive } from "../gaming/useGameVoice";

export type VoiceClip = { uri: string; durationMs: number; peaks?: string; mimeType: string; name: string };
type Props = { onCancel: () => void; onSend: (clip: VoiceClip) => Promise<void> };
type Take = { clip: VoiceClip; samples: number[] };
const LIMIT_SECONDS = 120;
const MIN_MS = 1000;
const BARS = 24;
const coral = "#FF8066";

// Downsample the same microphone levels used by the local preview. Only
// 24 four-bit peaks travel with the clip. Missing metering gets no waveform.
function envelope(samples: number[]) {
  if (!samples.some((peak) => peak > 0)) return undefined;
  const width = samples.length / BARS;
  return Array.from({ length: BARS }, (_, i) => {
    const start = Math.floor(i * width);
    const end = Math.max(start + 1, Math.floor((i + 1) * width));
    return Math.round(Math.max(...samples.slice(start, end)) * 15).toString(16);
  }).join("");
}

function discard(uri?: string | null) {
  if (!uri?.startsWith("file://")) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    /* The OS may already have evicted this cache file. */
  }
}

function time(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function Wave({ values, elapsed = 1 }: { values: number[]; elapsed?: number }) {
  const { colors: palette } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  // Pool actual peak levels across the whole take for playback. Live view
  // passes just its last 24 samples so each new measurement scrolls in.
  const width = Math.max(1, values.length / BARS);
  return (
    <View style={s.wave} importantForAccessibility="no-hide-descendants">
      {Array.from({ length: BARS }, (_, i) => {
        const start = Math.floor(i * width);
        const slice = values.slice(start, Math.max(start + 1, Math.floor((i + 1) * width)));
        const peak = Math.max(0, ...slice);
        return (
          <View
            key={i}
            style={[
              s.bar,
              {
                height: 3 + peak * 26,
                backgroundColor:
                  slice.length && i / Math.min(BARS, values.length) < elapsed ? palette.accent : palette.line,
              },
            ]}
          />
        );
      })}
    </View>
  );
}

function Action({
  label,
  doIt,
  primary,
  disabled,
  children,
}: {
  label: string;
  doIt: () => void;
  primary?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const s = useThemeStyles(buildStyles);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={doIt}
      style={({ pressed }) => [s.action, primary && s.primary, (pressed || disabled) && s.dim]}
    >
      {children}
    </Pressable>
  );
}

export function VoiceNoteRecorder({ onCancel, onSend }: Props) {
  const { colors: palette } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  const room = useLiveRoom();
  const game = useGameVoiceAudioActive();
  const focused = useIsFocused();
  const [take, setTake] = useState<Take>();
  const [problem, setProblem] = useState("");
  const [settings, setSettings] = useState(false);
  const voice = useRef(false);
  voice.current = !!room.active || game;
  const [cancelled, setCancelled] = useState(false);
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  const close = () => {
    setCancelled(true);
    cancel.current();
  };
  useEffect(() => {
    if (!focused) {
      setCancelled(true);
      cancel.current();
    }
  }, [focused]);

  const blocked = room.active
    ? "Leave the live room before recording a voice note."
    : game
      ? "Turn off game voice before recording a voice note."
      : Platform.OS !== "ios" && Platform.OS !== "android"
        ? "Open the mobile app to record a voice note."
        : "";
  // Ending a live session must never start capture without a fresh tap.
  useEffect(() => {
    if (blocked) {
      setTake(undefined);
      setSettings(false);
      setProblem("Tap to start a new voice note.");
    }
  }, [blocked]);

  if (!focused || cancelled) return null;
  const warning = blocked || problem;
  return (
    <View style={s.tray}>
      {warning ? (
        <View style={s.row}>
          <Action label="Close voice note" doIt={close}>
            <X size={21} color={palette.text} />
          </Action>
          <Text style={s.feedback} accessibilityRole="alert">
            {warning}
          </Text>
          {!blocked &&
            (settings ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open microphone settings"
                onPress={() => {
                  close();
                  void Linking.openSettings().catch(() => undefined);
                }}
                style={s.settings}
              >
                <Text style={s.link}>Settings</Text>
              </Pressable>
            ) : (
              <Action
                label="Record again"
                doIt={() => {
                  setProblem("");
                  setSettings(false);
                }}
              >
                <RefreshCw size={20} color={coral} />
              </Action>
            ))}
        </View>
      ) : take ? (
        <Preview take={take} onSend={onSend} onCancel={close} />
      ) : (
        <Capture
          voice={voice}
          onCancel={close}
          ready={setTake}
          fail={(message, denied) => {
            setProblem(message);
            setSettings(!!denied);
          }}
        />
      )}
    </View>
  );
}

type CaptureProps = {
  onCancel: () => void;
  ready: (take: Take) => void;
  fail: (message: string, settings?: boolean) => void;
  voice: React.RefObject<boolean>;
};

function Capture(props: CaptureProps) {
  const { colors: palette } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  const [elapsed, setElapsed] = useState<number | null>(null);
  const [levels, setLevels] = useState<number[]>([]);
  const done = useRef<() => void>(() => {});
  const current = useRef(props);
  current.current = props;

  useEffect(() => {
    let cancelled = false,
      preparing = true,
      settled = false,
      recordingMode = false;
    let recorder: AudioRecorder | undefined,
      started = 0;
    let subscription: { remove: () => void } | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let duration = 0;
    const samples: number[] = [];
    const available = () => !cancelled && !current.current.voice.current;
    const interrupted = "Recording was interrupted. Try again.";

    async function finish(error?: string, event?: RecordingStatus, settings = false) {
      if (settled) return;
      settled = true;
      clearInterval(timer);
      subscription?.remove();
      let uri = event?.url;
      try {
        if (recorder) {
          uri ??= recorder.uri;
          if (!event?.isFinished && started) {
            duration = Math.max(duration, recorder.getStatus().durationMillis);
            await recorder.stop();
          } else if (event?.isFinished && started) {
            duration = Math.max(duration, Date.now() - started);
          }
          uri ||= recorder.uri;
        }
      } catch {
        error = interrupted;
      } finally {
        recorder?.release();
        // Never deactivate the shared session or reset another voice owner.
        if (recordingMode && !current.current.voice.current) {
          await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
        }
      }

      if (!error && duration < MIN_MS) error = "That was too short. Record at least one second.";
      if (available() && !error && uri?.startsWith("file://")) {
        try {
          const file = new File(uri);
          if (file.exists && file.size > 0) {
            current.current.ready({
              samples,
              clip: {
                uri,
                name: "Voice note.m4a",
                mimeType: "audio/mp4",
                peaks: envelope(samples),
                durationMs: Math.min(LIMIT_SECONDS * 1000, Math.round(duration)),
              },
            });
            return;
          }
        } catch {
          /* Fall through to the retry state. */
        }
      }
      discard(uri);
      if (available()) current.current.fail(error || interrupted, settings);
    }

    async function start() {
      try {
        let permission = await getRecordingPermissionsAsync();
        if (!available()) return;
        if (!permission.granted && permission.canAskAgain)
          permission = await requestRecordingPermissionsAsync();
        if (!available()) return;
        if (!permission.granted) {
          return finish("Allow microphone access to record voice notes.", undefined, !permission.canAskAgain);
        }
        if (AppState.currentState !== "active") return finish(interrupted);
        if (Platform.OS === "ios") {
          recordingMode = true;
          await setAudioModeAsync({
            allowsRecording: true,
            playsInSilentMode: true,
            allowsBackgroundRecording: false,
          });
          if (!available()) return;
        }

        // Own the native recorder through the end of async prepare/stop, even
        // when navigation removes this component before those calls settle.
        const preset = RecordingPresets.HIGH_QUALITY;
        recorder = new AudioModule.AudioRecorder({
          ...preset,
          ...(Platform.OS === "ios" ? preset.ios : preset.android),
          numberOfChannels: 1,
          bitRate: 64000,
          isMeteringEnabled: true,
        });
        subscription = recorder.addListener("recordingStatusUpdate", (event) => {
          if (event.hasError || event.mediaServicesDidReset) void finish(interrupted, event);
          else if (event.isFinished) void finish(undefined, event);
        });
        await recorder.prepareToRecordAsync();
        if (!available() || settled) return;
        if (AppState.currentState !== "active") return finish(interrupted);
        recorder.record({ forDuration: LIMIT_SECONDS });
        started = Date.now();
        setElapsed(0);
        timer = setInterval(() => {
          if (!available() || !recorder || settled) return;
          try {
            const status = recorder.getStatus();
            if (status.mediaServicesDidReset) return void finish(interrupted);
            if (!status.isRecording) {
              // Native auto-stop can deliver its completion event one tick later.
              if (Date.now() - started < (LIMIT_SECONDS - 1) * 1000) void finish(interrupted);
              else if (Date.now() - started > (LIMIT_SECONDS + 1) * 1000) void finish();
              return;
            }
            duration = Math.min(LIMIT_SECONDS * 1000, status.durationMillis);
            const db = status.metering ?? -60;
            samples.push(Number.isFinite(db) ? Math.min(1, Math.max(0, (db + 55) / 50)) : 0);
            setElapsed(duration);
            setLevels(samples.slice(-BARS));
          } catch {
            void finish(interrupted);
          }
        }, 100);
      } catch {
        await finish("Couldn’t start recording. Check your microphone and try again.");
      } finally {
        preparing = false;
        if (!available()) void finish();
      }
    }

    function abort() {
      cancelled = true;
      if (!preparing) void finish();
    }
    const listener = AppState.addEventListener("change", (state) => {
      // The OS microphone permission prompt may briefly mark iOS inactive.
      if (state === "background" || (state === "inactive" && started)) {
        abort();
        current.current.onCancel();
      }
    });
    done.current = () => void finish();
    void start();
    return () => {
      listener.remove();
      abort();
    };
  }, []);

  return (
    <View style={s.row}>
      <Action label="Discard recording" doIt={props.onCancel}>
        <Trash2 size={20} color={palette.text} />
      </Action>
      <View style={s.center}>
        <View style={s.between}>
          <View style={s.tag}>
            <Mic size={14} color={coral} />
            <Text style={s.label}>{elapsed === null ? "Opening mic…" : "Recording"}</Text>
          </View>
          <Text style={s.time}>{time(elapsed ?? 0)} / 2:00</Text>
        </View>
        <Wave values={levels} />
      </View>
      <Action label="Stop and review voice note" primary disabled={elapsed === null} doIt={done.current}>
        {elapsed === null ? (
          <ActivityIndicator color="#34190F" />
        ) : (
          <Square size={16} color="#34190F" fill="#34190F" />
        )}
      </Action>
    </View>
  );
}

function Preview({ take, onSend, onCancel }: Props & { take: Take }) {
  const { colors: palette } = useAppTheme();
  const s = useThemeStyles(buildStyles);

  const { clip, samples } = take;
  const player = useAudioPlayer(clip.uri, { keepAudioSessionActive: true, updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const sent = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") player.pause();
    });
    return () => {
      mounted.current = false;
      listener.remove();
      // React may immediately remount effects in development. Wait until
      // cleanup is final before deleting a preview or an in-flight upload.
      queueMicrotask(() => {
        if (!mounted.current && !sent.current) discard(clip.uri);
      });
    };
  }, [player, clip.uri]);
  const toggle = async () => {
    if (sent.current) return;
    try {
      if (status.playing) player.pause();
      else {
        if (status.didJustFinish || status.currentTime >= clip.durationMs / 1000) await player.seekTo(0);
        if (mounted.current && !sent.current && AppState.currentState === "active") player.play();
      }
    } catch {
      setError("Couldn’t play this preview.");
    }
  };
  const send = async () => {
    if (sent.current || !mounted.current) return;
    sent.current = true;
    setSending(true);
    setError("");
    try {
      player.pause();
      await onSend(clip);
      discard(clip.uri);
    } catch {
      sent.current = false;
      if (!mounted.current) {
        discard(clip.uri);
        return;
      }
      setError("Couldn’t send. Your recording is here to retry.");
      setSending(false);
    }
  };
  const played = Math.round((status.currentTime || 0) * 1000);
  return (
    <>
      <View style={s.row}>
        <Action label="Discard voice note" disabled={sending} doIt={onCancel}>
          <Trash2 size={20} color={palette.text} />
        </Action>
        <Action
          label={status.playing ? "Pause preview" : "Play preview"}
          disabled={sending || !status.isLoaded}
          doIt={() => void toggle()}
        >
          {status.playing ? (
            <Pause color={palette.text} size={19} fill={palette.text} />
          ) : (
            <Play color={palette.text} size={19} fill={palette.text} />
          )}
        </Action>
        <View style={s.center}>
          <View style={s.between}>
            <Text style={s.label}>Preview</Text>
            <Text style={s.time}>
              {time(played)} / {time(clip.durationMs)}
            </Text>
          </View>
          <Wave values={samples} elapsed={played / clip.durationMs} />
        </View>
        <Action label="Send voice note" primary disabled={sending || !!status.error} doIt={() => void send()}>
          {sending ? <ActivityIndicator color="#34190F" /> : <Send size={23} color="#34190F" />}
        </Action>
      </View>
      {error || status.error ? (
        <Text style={s.feedback} accessibilityRole="alert">
          {error || "Couldn’t play this preview."}
        </Text>
      ) : null}
    </>
  );
}

const buildStyles = ({ colors: palette }: AppPalette) => StyleSheet.create({
  tray: {
    flex: 1,
    minWidth: 0,
    borderRadius: 24,
    backgroundColor: palette.surface,
    borderColor: palette.raised,
    borderWidth: 1,
    padding: 9,
    gap: 7,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  center: { flex: 1, gap: 1, minWidth: 0 },
  between: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 3,
  },
  tag: { flexDirection: "row", alignItems: "center", gap: 4 },
  action: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: palette.raised,
  },
  primary: { backgroundColor: coral },
  settings: { minHeight: 44, justifyContent: "center", paddingHorizontal: 6 },
  dim: { opacity: 0.6 },
  wave: { flexDirection: "row", alignItems: "center", gap: 2, height: 30, overflow: "hidden" },
  bar: { flex: 1, maxWidth: 5, borderRadius: 4 },
  label: { color: palette.text, fontSize: 13, fontWeight: "700" },
  feedback: { flexShrink: 1, color: palette.text, fontSize: 14, lineHeight: 20, paddingHorizontal: 4 },
  time: { fontSize: 12, color: palette.muted, fontVariant: ["tabular-nums"] },
  link: { fontSize: 14, color: palette.accent, fontWeight: "700" },
});
