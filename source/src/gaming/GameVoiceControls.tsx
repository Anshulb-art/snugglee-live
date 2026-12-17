import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Headphones, Mic, MicOff, VolumeX } from "lucide-react-native";
import { useAuth } from "../context/AuthContext";
import { useLiveRoom, useRoomVoice } from "../room/LiveRoomProvider";
import type { GamePresentation } from "./gamePresentation";
import { useGameVoice } from "./useGameVoice";

/** Uses existing room audio when present; otherwise explicitly opts into match voice. */
export function GameVoiceControls({ matchId, enabled = true, onActiveChange, material }: {
  material?: GamePresentation;
  matchId?: string; enabled?: boolean; onActiveChange?: (active: boolean) => void;
}) {
  const room = useLiveRoom();
  const roomVoice = useRoomVoice();
  const { session } = useAuth();
  const game = useGameVoice({ matchId, available: enabled, blocked: !!room.active, userId: session?.user.id ?? "" });
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomError, setRoomError] = useState("");
  const roomMode = !!room.active;
  const connected = roomMode ? roomVoice.joined : game.state === "connected";
  const listening = roomMode ? roomVoice.listening && connected : connected;
  const muted = roomMode ? roomVoice.muted : game.muted;
  const connecting = roomMode ? roomVoice.joining : ["connecting", "reconnecting"].includes(game.state);
  const busy = roomBusy || game.busy;
  // A muted speaker may have a receive-only token until they opt in again.
  const me = room.snapshot?.me;
  const canSpeak = roomMode
    ? !!me?.canPublish && !me.micRestricted && !me.moderationMuted
    : game.canSpeak;
  const micDisabled = roomMode && !muted ? false : busy || (!canSpeak && muted);
  const error = roomError || (roomMode ? roomVoice.error : game.error);
  const active = enabled && listening;
  useEffect(() => { onActiveChange?.(active); }, [active, onActiveChange]);
  useEffect(() => () => onActiveChange?.(false), [onActiveChange]);

  const toggleRoom = async (mic: boolean) => {
    if (mic && micDisabled) return;
    if (roomBusy && !(mic && !muted)) return;
    setRoomBusy(true); setRoomError("");
    try {
      if (mic) {
        if (muted && !roomVoice.listening) await roomVoice.setListening(true);
        await roomVoice.toggleMute(!muted);
      } else if (roomVoice.listening) {
        // Self-mute through the existing server flow before turning playback off.
        if (!roomVoice.muted) await roomVoice.toggleMute(true);
        await roomVoice.setListening(false);
      } else await roomVoice.setListening(true);
    } catch (e) { setRoomError(e instanceof Error ? e.message : "Voice could not change."); }
    finally { setRoomBusy(false); }
  };
  if (!enabled) return null;
  if (!roomMode && !game.supported) return <View style={styles.notice}><Headphones size={14} color="#91A3AE" /><Text style={styles.hint}>Voice is available in the Snugglee mobile app.</Text></View>;
  const voiceLabel = connecting ? "Connecting" : listening ? "Voice on" : game.state === "error" && !roomMode ? "Retry voice" : "Voice off";
  const controlStyle = (on: boolean) => material && ({
    backgroundColor:on ? material.raised : material.surface,
    borderColor:on ? material.accent : material.light+"42"
  });
  const ink = (on: boolean) => on ? material?.light ?? "#9AD2BE" : material?.muted ?? "#AAB7BF";
  return <View style={styles.container}>
    <View style={styles.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${roomMode ? "Room" : "Game"} ${voiceLabel}. ${listening ? "Turn off voice" : "Turn on voice"}`} accessibilityState={{ disabled: busy || (roomMode && !connected), selected: listening }} disabled={busy || (roomMode && !connected)} onPress={() => roomMode ? void toggleRoom(false) : game.toggle()} style={[styles.control, listening && styles.selected, controlStyle(listening)]}>
        {connecting ? <ActivityIndicator size="small" color={ink(true)} /> : listening ? <Headphones size={17} color={ink(true)} /> : <VolumeX size={17} color={ink(false)} />}
        <Text style={[styles.label, listening && styles.activeLabel, {color:ink(listening)}]}>{voiceLabel}</Text>
      </Pressable>
      {connected && <Pressable accessibilityRole="button" accessibilityLabel={muted ? "Unmute microphone" : "Mute microphone"} accessibilityState={{ disabled: micDisabled, selected: !muted }} disabled={micDisabled} onPress={() => roomMode ? void toggleRoom(true) : void game.toggleMic()} style={[styles.control, !muted && styles.selected, !canSpeak && muted && styles.disabled, controlStyle(!muted)]}>
        {muted ? <MicOff size={17} color={ink(false)} /> : <Mic size={17} color={ink(true)} />}
        <Text style={[styles.label, !muted && styles.activeLabel,{color:ink(!muted)}]}>{muted && !canSpeak ? "Listen only" : muted ? "Unmute" : "Mute"}</Text>
      </Pressable>}
      {(roomMode || connected) && <Text style={[styles.detail, material && {color:material.muted}]}>{roomMode ? "Room audio" : `${game.remoteCount} on voice`}</Text>}
    </View>
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
  </View>;
}
const styles = StyleSheet.create({
  container: { gap: 6 }, row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  control: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 12, borderRadius: 13, backgroundColor: "#1D2A32", borderWidth: 1, borderColor: "#2B3B44" },
  selected: { backgroundColor: "#1E3731", borderColor: "#37594D" }, disabled: { opacity: 0.55 },
  label: { fontSize: 12, fontWeight: "600", color: "#CBD4D9" }, activeLabel: { color: "#ACDDC9" },
  detail: { fontSize: 11, color: "#8295A0", flexShrink: 1 }, notice: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 36 },
  hint: { color: "#91A3AE", fontSize: 11, flex: 1 }, error: { color: "#E9B4AC", fontSize: 11, lineHeight: 17 },
});
