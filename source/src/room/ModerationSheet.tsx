import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from "react-native";
import { Shield, MicOff } from "../components/VoiceIcons";
import { Check, LockKeyholeOpen, RefreshCw } from "lucide-react-native";
import { MODERATION_TIMERS } from "../services/roomModeration";
import { moderationAction } from "./api";
import { Action, roomStyles as s } from "./RoomSurface";
import { useRoomTone } from "./RoomTone";

function DurationPicker({
  minutes,
  setMinutes,
  permanentLabel,
  busy = false,
}: {
  minutes: number | null;
  setMinutes: (value: number | null) => void;
  permanentLabel?: string;
  busy?: boolean;
}) {
  const tone = useRoomTone();
  const options = permanentLabel
    ? [...MODERATION_TIMERS, { minutes: null, label: permanentLabel }]
    : MODERATION_TIMERS;
  return (
    <View style={[s.row, { flexWrap: "wrap", gap: 7 }]}>
      {options.map((option) => {
        const selected = minutes === option.minutes;
        return (
          <Pressable
            key={option.label}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: selected, disabled: busy }}
            disabled={busy}
            onPress={() => setMinutes(option.minutes)}
            style={{
              flexBasis: "45%",
              flexGrow: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 5,
              minHeight: 44,
              borderRadius: 11,
              padding: 7,
              borderWidth: 1,
              borderColor: selected ? tone.accent : tone.edge,
              backgroundColor: selected ? tone.lift : tone.panel,
            }}
          >
            {selected && <Check size={16} color={tone.accent} />}
            <Text
              style={{
                flexShrink: 1,
                color: selected ? tone.accent : tone.text,
                fontWeight: "600",
                fontSize: 13,
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Keep room-wide moderation separate from the local "Mute for me" control.
// The parent keys this panel by room, target, seat and current restrictions.
export function GuestMicControls({
  roomId,
  userId,
  name,
  muted,
  restricted,
  seatLocked,
  seatMuted,
  roomMuted,
  permanent,
  refresh,
}: {
  roomId: string;
  userId: string;
  name: string;
  muted: boolean;
  restricted: boolean;
  seatLocked: boolean;
  seatMuted: boolean;
  roomMuted: boolean;
  permanent: boolean;
  refresh: () => Promise<void>;
}) {
  const tone = useRoomTone();
  const [choosing, setChoosing] = useState(false);
  const [minutes, setMinutes] = useState<number | null>(5);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);
  const pending = useRef(false);
  const blocked = seatLocked || roomMuted || seatMuted;
  const status = seatLocked
    ? "Seat locked"
    : roomMuted
      ? "Room muted"
      : seatMuted
        ? "Seat muted"
        : restricted
          ? "Muted for everyone"
          : muted
            ? "Mic off"
            : "Mic on";
  const duration = MODERATION_TIMERS.find((option) => option.minutes === minutes)?.label;
  const label = waiting
    ? "Refresh mic status"
    : restricted
      ? "Allow self-unmute"
      : !choosing
        ? "Mute for everyone"
        : minutes === null
          ? "Mute until lifted"
          : "Mute for " + duration;
  const Icon = waiting ? RefreshCw : restricted ? LockKeyholeOpen : MicOff;
  const hint = seatLocked
    ? "Unlock the seat before changing this mic."
    : roomMuted
      ? "The host needs to turn off Mute all first."
      : seatMuted
        ? "This seat is muted by the host."
        : waiting
          ? "Waiting for the room to confirm the new mic status."
          : restricted
            ? "Lifting the mute leaves their mic off. Only they can turn it on."
            : choosing
              ? "They keep their seat. You can lift the mute early."
              : muted
                ? "They can turn their mic back on."
                : "";
  const change = async () => {
    if (pending.current || blocked) return;
    if (!waiting && !restricted && !choosing) {
      setChoosing(true);
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (!waiting) {
        // Never send self_mute, change local playback or move the guest.
        const result = restricted
          ? await moderationAction(roomId, "release_mic", { userId })
          : await moderationAction(roomId, "restrict", {
              userId,
              scope: "ROOM_MIC_MUTE",
              minutes,
              reason: reason.trim(),
            });
        if (result?.ok !== true)
          throw new Error("Couldn’t confirm the mic change. Refresh the room and try again.");
        // The snapshot is authoritative. A delayed refresh must not cause
        // another restriction to be created or show an unconfirmed release.
        setWaiting(true);
      }
      await refresh();
    } catch (e: any) {
      setError(e?.message || "Couldn’t update the microphone. Try again.");
    } finally {
      setBusy(false);
      pending.current = false;
    }
  };
  const statusColor = !blocked && !muted && !restricted ? tone.talk : tone.light;
  return (
    <View
      style={{
        borderRadius: 18,
        backgroundColor: tone.base,
        borderWidth: 1,
        borderColor: tone.edge,
        padding: 12,
        marginBottom: 10,
        gap: 10,
      }}
    >
      <View style={[s.row, { flexWrap: "wrap", justifyContent: "space-between", gap: 6 }]}>
        <View style={[s.row, { gap: 7 }]}>
          <Shield size={18} color={tone.accent} />
          <Text style={{ color: tone.text, fontSize: 14, fontWeight: "700" }}>Room microphone</Text>
        </View>
        <Text
          accessibilityLiveRegion="polite"
          style={{
            color: statusColor,
            backgroundColor: tone.lift,
            fontSize: 12,
            fontWeight: "700",
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderRadius: 14,
          }}
        >
          {status}
        </Text>
      </View>
      {choosing && !waiting && (
        <Text style={[s.text, { color: tone.text, fontWeight: "700" }]}>Mute {name} for everyone?</Text>
      )}
      {!!hint && <Text style={[s.muted, { color: tone.muted }]}>{hint}</Text>}
      {choosing && !waiting && (
        <>
          <DurationPicker
            minutes={minutes}
            setMinutes={setMinutes}
            permanentLabel={permanent ? "Until lifted" : undefined}
            busy={busy}
          />
          <TextInput
            accessibilityLabel="Reason for microphone mute"
            placeholder="Reason (optional)"
            placeholderTextColor={tone.muted}
            maxLength={500}
            editable={!busy}
            value={reason}
            onChangeText={setReason}
            multiline
            style={[s.field, { marginVertical: 0, color: tone.text, backgroundColor: tone.panel }]}
          />
        </>
      )}
      {!blocked && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={
            waiting
              ? "Check the latest room microphone status."
              : restricted
                ? "Lets this member decide when to turn on their microphone."
                : !choosing
                  ? "Choose a duration and confirm."
                  : undefined
          }
          disabled={busy}
          accessibilityState={{ disabled: busy, busy }}
          onPress={change}
          style={({ pressed }) => [
            s.row,
            {
              gap: 8,
              backgroundColor: tone.accent,
              borderRadius: 13,
              minHeight: 48,
              justifyContent: "center",
              paddingHorizontal: 10,
              paddingVertical: 10,
              opacity: pressed || busy ? 0.76 : 1,
            },
          ]}
        >
          {busy ? (
            <ActivityIndicator size="small" color={tone.onAccent} />
          ) : (
            <Icon size={20} color={tone.onAccent} />
          )}
          <Text style={{ color: tone.onAccent, fontSize: 15, fontWeight: "700", flexShrink: 1 }}>
            {label}
          </Text>
        </Pressable>
      )}
      {choosing && !waiting && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel mute"
          disabled={busy}
          onPress={() => {
            setChoosing(false);
            setError("");
            setMinutes(5);
            setReason("");
          }}
          style={{ alignItems: "center", justifyContent: "center", minHeight: 44 }}
        >
          <Text style={{ color: tone.muted, fontWeight: "600" }}>Cancel mute</Text>
        </Pressable>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
    </View>
  );
}
export const scopes: Record<string, string> = {
  ROOM_MIC_MUTE: "Mute microphone",
  ROOM_CHAT: "Room chat mute",
  ROOM_MIC: "Room microphone restriction",
  ROOM_CHAT_MIC: "Room chat + mic restriction",
  ROOM_ACCESS: "Kick / room restriction",
  GLOBAL_CHAT: "Global chat mute",
  GLOBAL_MIC: "Global microphone restriction",
  GLOBAL_ACCOUNT: "Account suspension",
};
export function ModerationDurationSheet({
  roomId,
  userId,
  name,
  scope,
  permanent,
  onSaved,
}: {
  roomId: string | null;
  userId: string;
  name: string;
  scope: string;
  permanent: boolean;
  onSaved: () => void;
}) {
  const tone = useRoomTone();
  const [minutes, setMinutes] = useState<number | null>(30),
    [reason, setReason] = useState("");
  return (
    <View>
      <Text style={[s.title, { color: tone.text }]}>
        {scopes[scope]} · {name}
      </Text>
      <Text style={[s.muted, { color: tone.muted, marginVertical: 12 }]}>
        {scope === "ROOM_MIC" || scope === "ROOM_CHAT_MIC"
          ? "This removes the member from their mic. They can request a seat when the restriction ends."
          : "Choose how long the restriction should last."}
      </Text>
      <DurationPicker
        minutes={minutes}
        setMinutes={setMinutes}
        permanentLabel={permanent ? "Permanent" : undefined}
      />
      <TextInput
        accessibilityLabel="Reason for restriction"
        placeholder="Reason (visible to the member where applicable)"
        placeholderTextColor={tone.muted}
        value={reason}
        onChangeText={setReason}
        maxLength={500}
        multiline
        style={[s.field, { color: tone.text, backgroundColor: tone.base }]}
      />
      <Action
        label="Apply restriction"
        danger
        onPress={() =>
          new Promise<void>((resolve) =>
            Alert.alert(
              `${scopes[scope]}?`,
              `${name} · ${minutes === null ? "Permanent" : minutes + " minutes"}${reason ? "\n" + reason : ""}`,
              [
                { text: "Cancel", style: "cancel", onPress: () => resolve() },
                {
                  text: "Apply",
                  style: "destructive",
                  onPress: () => {
                    void moderationAction(roomId, "restrict", {
                      userId,
                      scope,
                      minutes,
                      reason,
                    })
                      .then(() => {
                        onSaved();
                        resolve();
                      })
                      .catch((e) => {
                        Alert.alert("Could not apply restriction", e.message);
                        resolve();
                      });
                  },
                },
              ],
              { cancelable: true, onDismiss: () => resolve() },
            ),
          )
        }
      />
    </View>
  );
}
export function ModerationHistory({
  roomId,
  userId,
  blockOnly = false,
}: {
  roomId: string | null;
  userId?: string;
  blockOnly?: boolean;
}) {
  const tone = useRoomTone();
  const [rows, setRows] = useState<any[]>([]),
    [error, setError] = useState("");
  const load = async () => {
    try {
      const next = await moderationAction(roomId, "history", userId ? { userId } : {});
      setRows(blockOnly ? next.filter((r: any) => r.scope === "ROOM_ACCESS" && r.status === "active") : next);
      setError("");
    } catch (e: any) {
      setError(e.message);
    }
  };
  useEffect(() => {
    void load();
  }, [roomId, userId]);
  return (
    <View>
      {error ? <Text style={s.error}>{error}</Text> : null}
      <Action label="Refresh history" onPress={load} />
      {rows.map((r) => (
        <View
          key={r.id}
          style={{
            borderBottomWidth: 1,
            borderColor: tone.edge,
            paddingVertical: 16,
          }}
        >
          <Text style={[s.text, { fontWeight: "700" }]}>
            {r.target_name} · {scopes[r.scope]}
          </Text>
          <Text style={s.muted}>
            {r.status} · by {r.moderator_name}
          </Text>
          <Text style={s.muted}>
            {new Date(r.created_at).toLocaleString()} →{" "}
            {r.expires_at ? new Date(r.expires_at).toLocaleString() : "Permanent"}
          </Text>
          {r.reason ? <Text style={s.text}>{r.reason}</Text> : null}
          {r.status === "active" && r.can_revoke ? (
            <Action
              label="Revoke restriction"
              onPress={async () => {
                await moderationAction(roomId, "revoke", { id: r.id });
                await load();
              }}
            />
          ) : null}
        </View>
      ))}
      {!rows.length && !error ? <Text style={s.muted}>No restrictions in this history.</Text> : null}
    </View>
  );
}
