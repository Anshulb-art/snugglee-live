import { useRoomTone } from "./RoomTone";
import React, { useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { X } from "../components/VoiceIcons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
export const ink = {
  bg: "#130E1E",
  surface: "#241A30",
  raised: "#352440",
  line: "#F4D9E51A",
  text: "#FFF7FB",
  muted: "#C9B6CE",
  gold: "#F0D5A4",
  teal: "#CEBEFF",
  danger: "#FFAFC6",
};
export const roomStyles = StyleSheet.create({
  title: { color: ink.text, fontSize: 20, fontWeight: "700" },
  text: { color: ink.text, fontSize: 14, lineHeight: 21 },
  muted: { color: ink.muted, fontSize: 13, lineHeight: 20 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  section: {
    color: ink.muted,
    fontSize: 11,
    letterSpacing: 1.8,
    fontWeight: "700",
    marginTop: 24,
    marginBottom: 12,
  },
  field: {
    color: ink.text,
    backgroundColor: ink.bg,
    borderRadius: 12,
    padding: 14,
    minHeight: 48,
    fontSize: 15,
    marginVertical: 7,
  },
  error: { color: ink.danger, lineHeight: 21, marginVertical: 10 },
  chip: {
    backgroundColor: ink.raised,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 5,
    color: ink.text,
    fontSize: 12,
  },
  button: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: ink.raised,
    paddingHorizontal: 15,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: ink.text, fontSize: 14, fontWeight: "600" },
});
export function IconButton({
  icon: Icon,
  label,
  onPress,
  disabled = false,
  color,
}: {
  icon: any;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
}) {
  const tone = useRoomTone();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={2}
      style={({ pressed }) => ({
        minHeight: 44,
        minWidth: 44,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.35 : pressed ? 0.6 : 1,
      })}
    >
      <Icon size={23} color={color ?? tone.light} accent={tone.accent} strokeWidth={1.9} />
    </Pressable>
  );
}
export function Sheet({
  title,
  visible,
  onClose,
  children,
  scroll = true,
}: {
  title: string;
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  scroll?: boolean;
}) {
  const tone = useRoomTone();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          accessibilityLabel="Close panel"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: "#0009" }]}
        />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: tone.base,
            borderWidth: 1,
            borderColor: tone.edge,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            maxHeight: "88%",
            paddingHorizontal: 20,
            paddingBottom: Math.max(20, insets.bottom),
            paddingTop: 8,
          }}
        >
          <View
            style={{
              width: 32,
              height: 4,
              borderRadius: 2,
              backgroundColor: tone.edge,
              alignSelf: "center",
              margin: 4,
            }}
          />
          <View style={[roomStyles.row, { justifyContent: "space-between", marginBottom: 10 }]}>
            <Text accessibilityRole="header" style={[roomStyles.title, { color: tone.text }]}>
              {title}
            </Text>
            <IconButton icon={X} label="Close panel" onPress={onClose} />
          </View>
          {scroll ? (
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 12 }}>
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </View>
      </View>
    </Modal>
  );
}
export function Action({
  label,
  onPress,
  danger = false,
  tile,
  disabled = false,
}: {
  label: string;
  onPress: () => Promise<unknown> | void;
  danger?: boolean;
  tile?: { caption: string; icon: typeof X; width: "33.33%" | "50%" | "100%" };
  disabled?: boolean;
}) {
  const tone = useRoomTone();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    pending = useRef(false);
  const Mark = tile?.icon;
  return (
    <View style={tile ? { width: tile.width, paddingHorizontal: 3 } : undefined}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled || busy}
        onPress={async () => {
          if (pending.current) return;
          pending.current = true;
          setBusy(true);
          setError("");
          try {
            await onPress();
          } catch (e: any) {
            setError(e.message || "Please try again.");
          } finally {
            pending.current = false;
            setBusy(false);
          }
        }}
        style={[
          roomStyles.button,
          tile && { minHeight: 76, flexGrow: 1, gap: 7, paddingHorizontal: 3, paddingVertical: 9, borderRadius: 16 },
          {
            marginVertical: 4,
            backgroundColor: danger ? "#471D29" : tone.panel,
            borderWidth: 1,
            borderColor: danger ? "#EF8B9A47" : tone.edge,
            opacity: disabled ? 0.45 : 1,
          },
        ]}
      >
        {busy ? (
          <ActivityIndicator color={tone.accent} />
        ) : (
          <>
            {Mark && <Mark size={24} color={tone.light} accent={tone.accent} strokeWidth={1.85} />}
            <Text style={[roomStyles.buttonText, { color: danger ? ink.danger : tone.light },
              tile && { fontSize: 13, textAlign: "center" }]}>{tile?.caption ?? label}</Text>
          </>
        )}
      </Pressable>
      {error ? (
        <Text accessibilityRole="alert" style={roomStyles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
