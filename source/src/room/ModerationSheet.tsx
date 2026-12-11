import React, { useEffect, useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import { moderationAction } from "./api";
import { Action, ink, roomStyles as s } from "./RoomSurface";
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
  const [minutes, setMinutes] = useState<number | null>(30),
    [reason, setReason] = useState("");
  return (
    <View>
      <Text style={s.title}>
        {scopes[scope]} · {name}
      </Text>
      <Text style={[s.muted, { marginVertical: 12 }]}>
        The restriction applies for the selected duration. Removing a microphone
        restriction lets the member unmute themselves.
      </Text>
      {[
        [5, "5 minutes"],
        [30, "30 minutes"],
        [1440, "24 hours"],
        [10080, "7 days"],
        [43200, "30 days"],
        ...(permanent ? [[null, "Permanent"]] : []),
      ].map(([value, label]) => (
        <Pressable
          key={String(value)}
          accessibilityRole="radio"
          accessibilityState={{ checked: minutes === value }}
          onPress={() => setMinutes(value as number | null)}
          style={[
            s.row,
            {
              minHeight: 48,
              paddingHorizontal: 12,
              backgroundColor: minutes === value ? ink.raised : "transparent",
              borderRadius: 12,
            },
          ]}
        >
          <Text style={{ color: ink.gold, fontSize: 18 }}>
            {minutes === value ? "●" : "○"}
          </Text>
          <Text style={s.text}>{label}</Text>
        </Pressable>
      ))}
      <TextInput
        accessibilityLabel="Reason for restriction"
        placeholder="Reason (visible to the member where applicable)"
        placeholderTextColor={ink.muted}
        value={reason}
        onChangeText={setReason}
        maxLength={500}
        multiline
        style={s.field}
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
  const [rows, setRows] = useState<any[]>([]),
    [error, setError] = useState("");
  const load = async () => {
    try {
      const next = await moderationAction(
        roomId,
        "history",
        userId ? { userId } : {},
      );
      setRows(
        blockOnly
          ? next.filter(
              (r: any) => r.scope === "ROOM_ACCESS" && r.status === "active",
            )
          : next,
      );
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
            borderColor: ink.line,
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
            {r.expires_at
              ? new Date(r.expires_at).toLocaleString()
              : "Permanent"}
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
      {!rows.length && !error ? (
        <Text style={s.muted}>No restrictions in this history.</Text>
      ) : null}
    </View>
  );
}
