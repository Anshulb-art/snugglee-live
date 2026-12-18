import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Heart, Plus } from "../components/VoiceIcons";
import { useAppTheme } from "../theme/appearance";
import { useAIContacts } from "../services/aiContacts";
import { FriendPortrait } from "./FriendPortrait";
import { friends, type Friend } from "./FriendSession";

export { useAIContacts };
type Props = { owner: string; friend: Friend };

export function FriendContactButton({ owner, friend }: Props) {
  const { saved, setSaved, loading, saving, error, retry } = useAIContacts(owner);
  const added = saved.includes(friend);
  const color = friends[friend].accent;
  const label =
    error === "load"
      ? "Retry loading friends"
      : added
        ? "Remove " + friend + " from friends"
        : "Add " + friend + " as friend";
  return (
    <View style={s.control}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Only the AI shortcut is saved on this device."
        accessibilityState={{ busy: loading || !!saving }}
        disabled={loading || !!saving}
        onPress={() => (error === "load" ? retry() : setSaved(friend, !added))}
        style={({ pressed }) => [s.toggle, (pressed || loading || !!saving) && s.pressed]}
      >
        {added ? <Heart size={18} color={color} /> : <Plus size={18} color={color} />}
        <Text style={[s.action, { color }]}>{loading ? "Checking friends…" : label}</Text>
      </Pressable>
      {error === friend && (
        <Text style={s.error} accessibilityLiveRegion="polite">
          Couldn’t update your friends. Try again.
        </Text>
      )}
    </View>
  );
}

export function AIContactRow({ owner, friend, onOpen }: Props & { onOpen: () => void }) {
  const { colors } = useAppTheme();
  const { saved, saving, setSaved, error } = useAIContacts(owner);
  if (!saved.includes(friend)) return null;
  return (
    <View style={[s.contact, { borderColor: colors.line }]}>
      <View style={s.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={"Open " + friend + ", AI friend on this device"}
          onPress={onOpen}
          style={({ pressed }) => [s.open, pressed && s.pressed]}
        >
          <FriendPortrait name={friend} phase="idle" size={49} />
          <View style={s.copy}>
            <Text style={[s.name, { color: colors.text }]}>{friend}</Text>
            <Text style={[s.sub, { color: colors.muted }]}>AI friend · On this device</Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={"Remove " + friend + " from friends"}
          disabled={!!saving}
          onPress={() => setSaved(friend, false)}
          style={({ pressed }) => [s.remove, (pressed || !!saving) && s.pressed]}
        >
          <Text style={[s.action, { color: colors.violet }]}>Remove</Text>
        </Pressable>
      </View>
      {error === friend && (
        <Text style={[s.sub, { color: colors.accent }]} accessibilityLiveRegion="polite">
          Couldn’t update your friends. Try again.
        </Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  control: { alignItems: "center" },
  toggle: {
    alignItems: "center",
    flexDirection: "row",
    backgroundColor: "#352E44",
    borderRadius: 24,
    paddingHorizontal: 15,
    minHeight: 44,
    gap: 7,
  },
  action: { fontWeight: "700", fontSize: 14, flexShrink: 1 },
  error: { marginTop: 6, color: "#FFD6A7", fontSize: 13 },
  pressed: { opacity: 0.6 },
  contact: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 11 },
  row: { flexDirection: "row", gap: 6, alignItems: "center" },
  open: { flex: 1, flexDirection: "row", alignItems: "center", gap: 14 },
  copy: { gap: 3, flex: 1 },
  name: { fontSize: 17, fontWeight: "700" },
  sub: { fontSize: 14, lineHeight: 20 },
  remove: { minHeight: 44, justifyContent: "center", paddingHorizontal: 6 },
});
