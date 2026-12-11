import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  Ban,
  ChevronLeft,
  Clock3,
  LogOut,
  MicOff,
  MoreHorizontal,
  ShieldAlert,
  UserX,
} from "lucide-react-native";
import { MODERATION_TIMERS } from "../services/roomModeration";

export type ModerationAction =
  "mute" | "unmute" | "kick" | "room_block" | "room_unblock";
type Choice = {
  action: ModerationAction | "personal_block";
  title: string;
  detail: string;
  minutes?: number;
  blocked?: boolean;
};
type Props = {
  initialTimer?: "mute" | "kick" | "room_block" | null;
  name: string;
  canModerate: boolean;
  canBlockRoom: boolean;
  canPersonalSafety?: boolean;
  forcedMuted: boolean;
  mutedUntil?: string | null;
  blocked: boolean | null;
  onModerate: (action: ModerationAction, minutes?: number) => Promise<void>;
  onBlock: (blocked: boolean) => Promise<void>;
  onReport: () => void;
  onBack: () => void;
};
export function ProfileActionsButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Open profile actions"
      hitSlop={8}
      onPress={onPress}
      style={{
        minWidth: 48,
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <MoreHorizontal color="#FFF" size={26} />
    </Pressable>
  );
}
export function RoomMemberActions(p: Props) {
  const [timer, setTimer] = useState<"mute" | "kick" | "room_block" | null>(
      p.initialTimer ?? null,
    ),
    [choice, setChoice] = useState<Choice | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [done, setDone] = useState("");
  const pending = useRef(false),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const choose = (next: Choice) => {
    setError("");
    setDone("");
    setChoice(next);
  };
  const run = async () => {
    if (!choice || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (choice.action === "personal_block")
        await p.onBlock(Boolean(choice.blocked));
      else await p.onModerate(choice.action, choice.minutes);
      if (mounted.current) {
        setDone(`${choice.title} applied.`);
        setChoice(null);
        setTimer(null);
      }
    } catch (e) {
      if (mounted.current)
        setError(
          e instanceof Error
            ? e.message
            : "Could not apply this action. Please try again.",
        );
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const row = (
    title: string,
    detail: string,
    Icon: any,
    press: () => void,
    disabled = false,
  ) => (
    <Pressable
      key={title}
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled || busy}
      onPress={press}
      style={({ pressed }) => [
        s.row,
        pressed && s.pressed,
        (disabled || busy) && s.disabled,
      ]}
    >
      <Icon size={21} color="#F3C987" />
      <View style={s.words}>
        <Text style={s.label}>{title}</Text>
        <Text style={s.detail}>{detail}</Text>
      </View>
    </Pressable>
  );
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to profile"
        disabled={busy}
        onPress={() => {
          if (choice) {
            setChoice(null);
            setError("");
          } else if (timer) setTimer(null);
          else p.onBack();
        }}
        style={s.back}
      >
        <ChevronLeft size={20} color="#FFF" />
        <Text style={s.label}>
          {choice
            ? "Review action"
            : timer
              ? "Choose duration"
              : "Profile actions"}
        </Text>
      </Pressable>
      {error ? (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      ) : null}
      {done ? (
        <Text accessibilityLiveRegion="polite" style={s.success}>
          {done}
        </Text>
      ) : null}
      {choice ? (
        <View style={s.confirm}>
          <Text style={s.title}>{choice.title}</Text>
          <Text style={s.detail}>
            {p.name} · {choice.detail}
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void run()}
            style={s.confirmButton}
          >
            {busy ? (
              <ActivityIndicator color="#17121F" />
            ) : (
              <Text style={s.confirmText}>
                Confirm {choice.title.toLowerCase()}
              </Text>
            )}
          </Pressable>
          <Text style={s.note}>
            This action applies to this room.
          </Text>
        </View>
      ) : timer ? (
        <View>
          {MODERATION_TIMERS.map((t) =>
            row(
              t.label,
              timer === "mute"
                ? "Microphone access returns after this timer."
                : "Rejoining is blocked until this timer ends.",
              Clock3,
              () =>
                choose({
                  action: timer,
                  title:
                    timer === "mute"
                      ? `Mute for ${t.label}`
                      : `${timer === "kick" ? "Kick" : "Block"} for ${t.label}`,
                  minutes: t.minutes,
                  detail:
                    timer === "mute"
                      ? "They stay in the room and can unmute themselves after the timer ends."
                      : "They leave this room and cannot return until the timer ends.",
                }),
            ),
          )}
        </View>
      ) : (
        <>
          {p.canModerate ? (
            <>
              <Text style={s.section}>ROOM CONTROLS</Text>
              {p.forcedMuted
                ? row(
                    "Release mute",
                    p.mutedUntil
                      ? `Muted until ${new Date(p.mutedUntil).toLocaleString()}`
                      : "Muted until an authorized moderator releases it.",
                    MicOff,
                    () =>
                      choose({
                        action: "unmute",
                        title: "Release mute",
                        detail: "They can turn their microphone on themselves.",
                      }),
                  )
                : row(
                    "Mute microphone",
                    "Keep them in the room with their microphone off.",
                    MicOff,
                    () =>
                      choose({
                        action: "mute",
                        title: "Mute microphone",
                        detail:
                          "Mute remains until an authorized moderator releases it.",
                      }),
                  )}
              {row(
                "Mute with timer",
                "Choose how long their microphone stays restricted.",
                Clock3,
                () => setTimer("mute"),
              )}
              {row(
                "Kick from room",
                "Remove now. They may join again.",
                LogOut,
                () =>
                  choose({
                    action: "kick",
                    title: "Kick from room",
                    detail:
                      "Remove from the room immediately. No rejoin timer.",
                  }),
              )}
              {row(
                "Kick with timer",
                "Remove now and prevent rejoining for a while.",
                Clock3,
                () => setTimer("kick"),
              )}
              {p.canBlockRoom ? (
                <>
                  {row(
                    "Block with timer",
                    "Block access to this room for a set duration.",
                    Clock3,
                    () => setTimer("room_block"),
                  )}
                  {row(
                    "Block from room",
                    "Prevent rejoining until you unblock them.",
                    ShieldAlert,
                    () =>
                      choose({
                        action: "room_block",
                        title: "Block from room",
                        detail:
                          "This block has no expiry. Manage it in Room blocks.",
                      }),
                  )}
                </>
              ) : null}
            </>
          ) : (
            <Text style={s.note}>
              Room controls are available only for members you have permission
              to moderate.
            </Text>
          )}
          {p.canPersonalSafety !== false ? <><Text style={s.section}>YOUR SAFETY</Text>
          {row(
            p.blocked ? "Unblock user" : "Block user",
            p.blocked
              ? "Allow contact with your account again."
              : "Block contact with your account. This does not remove them from the room.",
            UserX,
            () =>
              choose({
                action: "personal_block",
                title: p.blocked ? "Unblock user" : "Block user",
                blocked: !p.blocked,
                detail: p.blocked
                  ? "Remove your personal block."
                  : "Apply your personal account block.",
              }),
          )}
          {row(
            "Report user",
            "Tell the safety team about a problem.",
            Ban,
            p.onReport,
          )}</> : null}
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48 },
  section: {
    color: "#CEB9E9",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.4,
    marginTop: 18,
    marginBottom: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: "#FFFFFF14",
    minHeight: 64,
  },
  words: { flex: 1 },
  label: { color: "#FFF", fontSize: 16, fontWeight: "700" },
  detail: { color: "#C9C3D5", fontSize: 14, lineHeight: 21, marginTop: 4 },
  pressed: { backgroundColor: "#FFFFFF0C" },
  disabled: { opacity: 0.5 },
  error: { color: "#FFADAD", fontSize: 14, lineHeight: 21, marginVertical: 8 },
  success: {
    color: "#A5F1C6",
    fontSize: 14,
    lineHeight: 21,
    marginVertical: 8,
  },
  title: { color: "#FFF", fontSize: 22, fontWeight: "800" },
  confirm: { paddingVertical: 20 },
  confirmButton: {
    backgroundColor: "#F3C987",
    borderRadius: 14,
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24,
    padding: 12,
  },
  confirmText: { color: "#211727", fontSize: 16, fontWeight: "800" },
  note: { color: "#C9C3D5", fontSize: 13, lineHeight: 20, marginTop: 14 },
});
