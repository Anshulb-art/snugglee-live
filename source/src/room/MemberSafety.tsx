import React, { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Ban, Flag, Volume2, VolumeX, UserRoundCheck, RefreshCw } from "lucide-react-native";
import { contactExplanation, type usePersonalBlock } from "../hooks/usePersonalBlock";
import { useRoomVoice } from "./LiveRoomProvider";
import { ink, roomStyles as s } from "./RoomSurface";

function Tool({
  label,
  hint,
  icon: Icon,
  onPress,
  disabled = false,
  busy = false,
  active = false,
  danger = false,
}: {
  label: string;
  hint: string;
  icon: typeof Flag;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  active?: boolean;
  danger?: boolean;
}) {
  const color = active ? ink.gold : danger ? ink.danger : ink.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={() => {
        if (!disabled) onPress();
      }}
      style={({ pressed }) => [
        styles.tool,
        active && styles.active,
        { opacity: disabled && !busy ? 0.58 : pressed ? 0.74 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={ink.text} />
      ) : (
        <Icon size={20} strokeWidth={1.8} color={color} />
      )}
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function MemberSafety({
  name,
  userId,
  publicId,
  block,
  onReport,
}: {
  name: string;
  userId: string;
  publicId?: number;
  block: ReturnType<typeof usePersonalBlock>;
  onReport: () => void;
}) {
  const voice = useRoomVoice();
  const [error, setError] = useState("");
  const muted = voice.personallyMuted.has(userId);
  const ready = voice.joined && !voice.joining;
  const muteLabel = muted ? "Unmute for me" : "Mute for me";
  const muteHint = muted
    ? "Allow this member’s voice on your device again."
    : "Stop hearing this member until you leave the room. Others still hear them.";
  const changeMute = () => {
    if (!ready) return;
    setError("");
    try {
      voice.setPersonMuted(userId, Number(publicId), !muted);
    } catch {
      setError("Couldn’t change playback for this member. Reconnect to room audio and try again.");
    }
  };
  return (
    <View style={styles.container}>
      <View style={styles.tools}>
        <Tool
          label={muteLabel}
          hint={muteHint}
          icon={muted ? Volume2 : VolumeX}
          active={muted}
          disabled={!ready}
          onPress={changeMute}
        />
        <Tool
          label="Report"
          hint="Choose what happened and review your report before sending."
          icon={Flag}
          onPress={onReport}
        />
        <Tool
          label={block.blocked ? "Unblock" : "Block"}
          hint="Review how this changes direct messages."
          icon={block.blocked ? UserRoundCheck : Ban}
          danger={!block.blocked}
          active={!!block.blocked}
          busy={block.loading || block.saving}
          disabled={block.loading || block.saving || block.requested !== null}
          onPress={block.request}
        />
      </View>
      <Text style={styles.caption} accessibilityLiveRegion="polite">
        {!ready
          ? "Personal mute needs a room audio connection."
          : muted
            ? "Muted for you until you leave this room."
            : "Mute for me silences this voice on your device until you leave."}
        {block.blocked ? " You’ve blocked direct messages." : ""}
      </Text>
      {block.requested !== null && (
        <View style={styles.confirm}>
          <Text style={styles.title} accessibilityRole="header">
            {block.requested ? "Block" : "Unblock"} {name}?
          </Text>
          <Text style={s.muted}>{contactExplanation(block.requested)}</Text>
          <View style={styles.tools}>
            <Pressable
              style={styles.button}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              disabled={block.saving}
              onPress={block.cancel}
            >
              <Text style={[styles.label, { color: ink.text }]}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[styles.button, { backgroundColor: block.requested ? "#9E3857" : "#6F4DB7" }]}
              accessibilityRole="button"
              accessibilityLabel={block.requested ? "Confirm block" : "Confirm unblock"}
              accessibilityState={{ disabled: block.saving, busy: block.saving }}
              disabled={block.saving}
              onPress={block.confirm}
            >
              {block.saving ? (
                <ActivityIndicator color={ink.text} />
              ) : (
                <Text style={[styles.label, { color: ink.text }]}>
                  {block.requested ? "Block account" : "Unblock account"}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      {!!block.error && (
        <View style={styles.tools}>
          <Text accessibilityRole="alert" style={[s.error, { flex: 1 }]}>
            {block.error}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Check block status again"
            disabled={block.saving}
            onPress={block.retry}
            style={styles.retry}
          >
            <RefreshCw size={17} color={ink.text} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 4, marginBottom: 14, gap: 9 },
  tools: { flexDirection: "row", alignItems: "stretch", gap: 6 },
  tool: {
    flex: 1,
    minHeight: 72,
    paddingHorizontal: 3,
    paddingVertical: 10,
    justifyContent: "center",
    alignItems: "center",
    gap: 7,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: ink.line,
    backgroundColor: ink.bg + "88",
  },
  active: { backgroundColor: "#4D3440", borderColor: "#E0B57A77" },
  label: { fontSize: 13, lineHeight: 17, fontWeight: "600", textAlign: "center" },
  caption: { fontSize: 12, lineHeight: 18, color: ink.muted },
  confirm: { padding: 14, borderRadius: 16, backgroundColor: ink.bg, gap: 10 },
  title: { fontSize: 16, fontWeight: "700", color: ink.text },
  button: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 46,
    borderRadius: 13,
    backgroundColor: ink.raised,
    padding: 8,
  },
  retry: { width: 46, minHeight: 46, alignItems: "center", justifyContent: "center" },
});
