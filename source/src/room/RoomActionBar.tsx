import React, { useRef, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { Gamepad2, Gift, Hand, Mic, MicOff, MoreHorizontal } from "../components/VoiceIcons";
import { LinearGradient } from "expo-linear-gradient";
import { useAuth } from "../context/AuthContext";
import { controlRoomMic } from "../services/mic";
import { useLiveRoom, useRoomVoice } from "./LiveRoomProvider";
import { roomStyles as s } from "./RoomSurface";

export function RoomConnectionIndicator() {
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
          borderColor: "#D7C6FF20",
          backgroundColor: "#201831B8",
          justifyContent: "space-between",
          gap: 10,
        },
      ]}
    >
      <Text accessibilityLiveRegion="polite" style={{ color: "#FFE2A3", fontSize: 13, flexShrink: 1 }}>
        {text}
      </Text>
      <Text style={{ color: "#E0D9F5", fontSize: 13, fontWeight: "700" }}>Retry</Text>
    </Pressable>
  );
}

function RoomControl({
  icon: Icon,
  label,
  accessibilityLabel,
  onPress,
  disabled = false,
  color = "#F3F0FB",
  active = false,
  featured = false,
  indicator,
  compact = false,
}: {
  icon: any;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
  active?: boolean;
  featured?: boolean;
  indicator?: string;
  compact?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        if (!disabled) onPress();
      }}
      accessibilityHint={compact ? label : undefined}
      style={({ pressed }) => ({
        minHeight: compact ? 48 : 66,
        minWidth: 44,
        flex: compact ? undefined : 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        paddingVertical: 1,
        opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      <View style={{ height: 42, alignItems: "center", justifyContent: "center" }}>
        <LinearGradient
          colors={
            featured
              ? ["#FFB08D", "#FF856E", "#FC6D61"]
              : active
                ? ["#93F6DE", "#5AE1BB"]
                : ["#39354FDE", "#1A1A2DD9"]
          }
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: featured ? "#FFD3B3B0" : "#EDE3FF2E",
          }}
        >
          <Icon
            size={featured ? 26 : 24}
            color={featured ? "#401D33" : color}
            accent={featured ? "#FFF4CD" : active ? "#1A3D33" : "#FFC4A8"}
            strokeWidth={2}
          />
        </LinearGradient>
        {indicator ? (
          <View
            testID="room-microphone-state-dot"
            pointerEvents="none"
            style={{
              position: "absolute",
              width: 8,
              height: 8,
              right: 3,
              bottom: 3,
              borderRadius: 4,
              backgroundColor: indicator,
              borderWidth: 1.5,
              borderColor: "#191326",
            }}
          />
        ) : null}
      </View>
      {!compact ? (
        <Text
          numberOfLines={1}
          style={{
            color: "#ECE6F4",
            fontSize: 11,
            lineHeight: 15,
            fontWeight: active || featured ? "600" : "500",
          }}
        >
          {label}
        </Text>
      ) : null}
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
  const live = useLiveRoom(),
    voice = useRoomVoice(),
    { profile } = useAuth();
  const pending = useRef(false),
    [busy, setBusy] = useState(false);
  const snap = live.snapshot;
  if (!snap) return null;
  const own = snap.members.find((m) => m.user_id === profile?.id);
  const seated = own?.seat_number !== null && own?.seat_number !== undefined;
  const requested = snap.requests.some((r) => r.user_id === profile?.id);
  const hostMuted = snap.me.moderationMuted || snap.me.micRestricted;
  const disabled =
    busy ||
    (seated
      ? voice.muted && hostMuted
      : !requested && (snap.me.micRestricted || snap.settings?.allow_raise_hand === false));
  const mic = async () => {
    if (pending.current || disabled) return;
    pending.current = true;
    setBusy(true);
    try {
      if (seated) await voice.toggleMute();
      else {
        await controlRoomMic({ roomId: snap.room.id, action: requested ? "cancel" : "request" });
        await live.refresh();
      }
    } catch (e: any) {
      Alert.alert("Microphone", e.message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const microphoneOn = seated && voice.joined && !voice.muted && !hostMuted;
  const micLabel = seated
    ? hostMuted
      ? "Host muted"
      : !voice.joined
        ? "Audio off"
        : voice.muted
          ? "Muted"
          : "Mic on"
    : requested
      ? "Requested"
      : "Join mic";
  return (
    <View
      testID="room-primary-toolbar"
      style={[
        s.row,
        {
          flexDirection: composer && expanded ? "column" : "row",
          gap: composer ? 2 : 8,
          marginHorizontal: composer ? 7 : 12,
          marginTop: 5,
          paddingHorizontal: composer ? 6 : 2,
          paddingVertical: composer ? 6 : 3,
          borderRadius: 30,
          borderWidth: composer ? 1 : 0,
          borderColor: "#FFF8F31A",
          backgroundColor: composer ? "#131223DC" : "transparent",
          minHeight: composer ? 54 : 68,
          alignItems: composer && expanded ? "stretch" : "flex-end",
        },
      ]}
    >
      {composer ? (
        <View
          testID="room-dock-composer"
          style={{ flex: expanded ? undefined : 1, minWidth: 0, paddingBottom: 2 }}
        >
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
        <RoomControl
          icon={seated ? (voice.muted || hostMuted ? MicOff : Mic) : Hand}
          label={micLabel}
          accessibilityLabel={
            seated
              ? hostMuted
                ? "Microphone muted by the host"
                : voice.muted
                  ? "Unmute my microphone"
                  : "Mute my microphone"
              : requested
                ? "Cancel mic request"
                : "Request microphone"
          }
          disabled={disabled}
          color={microphoneOn ? "#201938" : "#F0EBFF"}
          active={microphoneOn}
          compact={!!composer}
          indicator={
            seated
              ? hostMuted
                ? "#FFB7CF"
                : voice.muted || !voice.joined
                  ? "#C8BDDD"
                  : "#79F2D2"
              : requested
                ? "#FFE2A3"
                : undefined
          }
          onPress={() => void mic()}
        />
        {!composer ? (
          <RoomControl
            icon={Gift}
            label="Gift"
            accessibilityLabel="Send gift"
            featured
            disabled={snap.room.gifts_enabled === false}
            onPress={onGift}
          />
        ) : null}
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
        {composer ? (
          <RoomControl
            icon={Gift}
            label="Gift"
            accessibilityLabel="Send gift"
            featured
            compact
            disabled={snap.room.gifts_enabled === false}
            onPress={onGift}
          />
        ) : null}
      </View>
    </View>
  );
}
