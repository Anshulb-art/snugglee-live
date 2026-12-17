import React, { useRef, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { Gamepad2, Gift, Hand, Mic, MicOff, MoreHorizontal } from "../components/VoiceIcons";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "../context/AuthContext";
import { controlRoomMic } from "../services/mic";
import { useLiveRoom, useRoomVoice } from "./LiveRoomProvider";
import { useRoomTone } from "./RoomTone";
import { roomStyles as s } from "./RoomSurface";

export function RoomConnectionIndicator() {
  const tone = useRoomTone();
  const voice = useRoomVoice();
  const { session, error } = useLiveRoom();
  const detail = voice.error || error || session.error;
  const healthy = voice.joined && !["connecting", "poor", "fair"].includes(voice.network);
  if (healthy && !detail) return null;
  const text =
    voice.network === "connecting"
      ? "Reconnecting to the room…"
      : !voice.joined
        ? "Audio disconnected"
        : voice.network === "poor" || voice.network === "fair"
          ? "Connection is a little weak"
          : "Room connection needs attention";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${text}. Open connection details and retry`}
      onPress={() =>
        Alert.alert("Room connection", detail || text, [
          { text: "Retry voice", onPress: voice.reconnect },
          { text: "Close", style: "cancel" },
        ])
      }
      style={[
        s.row,
        {
          minHeight: 44,
          paddingHorizontal: 14,
          marginHorizontal: 14,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: tone.edge,
          backgroundColor: tone.base + "EA",
          justifyContent: "space-between",
          gap: 10,
        },
      ]}
    >
      <Text accessibilityLiveRegion="polite" style={{ color: tone.light, fontSize: 13, flexShrink: 1 }}>
        {text}
      </Text>
      <Text style={{ color: tone.accent, fontSize: 13, fontWeight: "700" }}>Retry</Text>
    </Pressable>
  );
}

function RoomControl({
  icon: Icon,
  label,
  accessibilityLabel,
  onPress,
  disabled = false,
  featured = false,
  compact = false,
}: {
  icon: typeof Gift;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
  featured?: boolean;
  compact?: boolean;
}) {
  const tone = useRoomTone();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        if (!disabled) onPress();
      }}
      style={({ pressed }) => ({
        minHeight: compact ? 48 : 64,
        minWidth: 44,
        flex: compact ? undefined : 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        opacity: disabled ? 0.45 : pressed ? 0.68 : 1,
      })}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: featured ? tone.lift : "transparent",
          borderWidth: featured ? 1 : 0,
          borderColor: tone.edge,
        }}
      >
        <Icon
          size={featured ? 25 : 26}
          color={featured ? tone.accent : tone.light}
          accent={featured ? tone.light : tone.accent}
          strokeWidth={2}
        />
      </View>
      {!compact && (
        <Text numberOfLines={1} style={{ color: tone.light, fontSize: 12, fontWeight: "600" }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

// One control for the full room, writing a message, and the minimized player.
// The visible label is the action. Its state comes from the local audio engine.
export function RoomMicrophone({
  standalone = false,
  mini = false,
}: {
  standalone?: boolean;
  mini?: boolean;
}) {
  const live = useLiveRoom();
  const voice = useRoomVoice();
  const { session, profile } = useAuth();
  const tone = useRoomTone();
  const pending = useRef<"open" | "close" | "request" | null>(null);
  const [busy, setBusy] = useState(false);
  const snap = live.snapshot;
  const uid = session?.user?.id ?? profile?.id;
  if (!snap || !uid) return null;
  const own = snap.members.find((m) => m.user_id === uid);
  const seated = own?.seat_number != null;
  const requested = snap.requests.some((r) => r.user_id === uid);
  if (mini && !seated) return null;
  const speaking = seated && voice.joined && voice.muted === false;
  const restricted = snap.me.moderationMuted || snap.me.micRestricted;
  const locked = !speaking && (restricted || snap.me.canPublish !== true);
  const waiting = !seated && !requested && (!own || restricted || snap.settings?.allow_raise_hand === false);
  const mustClose = speaking && pending.current !== "close";
  const disabled = (busy && !mustClose) || (seated ? !speaking && (locked || !voice.joined) : waiting);
  const action = seated ? (speaking ? "close" : "open") : "request";
  const handle = async () => {
    if (disabled || (pending.current && !mustClose)) return;
    pending.current = action;
    setBusy(true);
    try {
      if (seated) {
        // A delayed tap on Mute must never toggle a now-silent microphone back on.
        await voice.toggleMute(action === "close");
      } else {
        await controlRoomMic({ roomId: snap.room.id, action: requested ? "cancel" : "request" });
        await live.refresh();
      }
    } catch (e: any) {
      if (pending.current === action) Alert.alert("Microphone", e.message || "Try again in a moment.");
    } finally {
      if (pending.current === action) {
        pending.current = null;
        setBusy(false);
      }
    }
  };
  const status = !seated
    ? requested
      ? "Requested"
      : waiting
        ? "Requests off"
        : "Join mic"
    : !voice.joined
      ? "Audio off"
      : speaking
        ? "Mic on"
        : locked
          ? "Host muted"
          : "Muted";
  const label = !seated
    ? requested
      ? "Cancel request"
      : waiting
        ? "Mic locked"
        : "Ask to talk"
    : speaking
      ? "Mute"
      : !voice.joined
        ? "Audio off"
        : locked
          ? "Mic locked"
          : "Unmute";
  const accessibilityLabel = !seated
    ? requested
      ? "Cancel mic request"
      : "Request microphone"
    : speaking
      ? "Mute my microphone"
      : !voice.joined
        ? "Microphone disconnected"
        : locked
          ? "Microphone muted by the host"
          : "Unmute my microphone";
  const Icon = !seated && !waiting ? Hand : speaking ? Mic : MicOff;
  const inactive = waiting || (seated && !speaking && (!voice.joined || locked));
  const color = inactive ? tone.muted : tone.onAccent;
  const fill = speaking ? tone.talk : tone.accent;
  return (
    <Pressable
      testID="room-microphone"
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: status }}
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={handle}
      style={({ pressed }) => ({
        minWidth: 44,
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed && !disabled ? 0.76 : 1,
        flexShrink: 0,
        gap: 2,
      })}
    >
      <LinearGradient
        colors={inactive ? [tone.lift, tone.panel] : [speaking ? tone.talk : tone.light, fill, fill]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.7, y: 1 }}
        style={{
          minHeight: 46,
          minWidth: mini ? 88 : 102,
          borderRadius: 23,
          paddingHorizontal: mini ? 9 : 12,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 5,
          borderWidth: 1,
          borderColor: inactive ? tone.edge : tone.light + "80",
        }}
      >
        <Icon size={mini ? 20 : 23} color={color} accent={color} strokeWidth={2.25} />
        <Text
          testID="room-microphone-action"
          numberOfLines={1}
          maxFontSizeMultiplier={1.35}
          style={{
            color,
            fontSize: requested && !seated ? 12 : mini ? 13 : 14,
            fontWeight: "800",
            letterSpacing: -0.22,
          }}
        >
          {busy && !speaking && !inactive ? "Wait…" : label}
        </Text>
      </LinearGradient>
      {standalone && <Text style={{ color: tone.muted, fontSize: 11 }}>{status}</Text>}
    </Pressable>
  );
}

export function RoomActionBar({
  onGift,
  onGames,
  onMore,
  composer,
  reactionControl,
  expanded = false,
}: {
  onGift: () => void;
  onGames: () => void;
  onMore: () => void;
  composer?: React.ReactNode;
  reactionControl?: React.ReactNode;
  expanded?: boolean;
}) {
  const live = useLiveRoom();
  const tone = useRoomTone();
  const snap = live.snapshot;
  if (!snap) return null;
  return (
    <View
      testID="room-primary-toolbar"
      style={[
        s.row,
        {
          flexDirection: composer && expanded ? "column" : "row",
          gap: expanded ? 4 : 5,
          marginHorizontal: 8,
          marginTop: 6,
          paddingHorizontal: 6,
          paddingVertical: 6,
          borderRadius: expanded ? 24 : 32,
          borderWidth: 1,
          borderColor: tone.edge,
          backgroundColor: tone.base + "F2",
          minHeight: 60,
          alignItems: composer && expanded ? "stretch" : "center",
        },
      ]}
    >
      {composer ? (
        <View testID="room-dock-composer" style={{ flex: expanded ? undefined : 1, minWidth: 0 }}>
          {composer}
        </View>
      ) : null}
      <View
        testID="room-dock-actions"
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: expanded ? "space-around" : "flex-start",
          flex: !composer ? 1 : undefined,
        }}
      >
        <RoomMicrophone standalone={!composer} />
        {!composer && (
          <RoomControl
            icon={Gift}
            label="Gift"
            accessibilityLabel="Send gift"
            featured
            disabled={snap.room.gifts_enabled === false}
            onPress={onGift}
          />
        )}
        <RoomControl
          icon={Gamepad2}
          label="Games"
          accessibilityLabel="Play games together"
          compact={!!composer}
          onPress={onGames}
          disabled={snap.room.games_enabled === false}
        />
        {composer ? (
          reactionControl
        ) : (
          <RoomControl
            icon={MoreHorizontal}
            label="More"
            accessibilityLabel="More room controls"
            onPress={onMore}
          />
        )}
        {composer && (
          <RoomControl
            icon={Gift}
            label="Gift"
            accessibilityLabel="Send gift"
            featured
            compact
            disabled={snap.room.gifts_enabled === false}
            onPress={onGift}
          />
        )}
      </View>
    </View>
  );
}
