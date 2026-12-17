import { useThemeStyles, type AppPalette, useAppTheme } from "../theme/appearance";
import {publicError} from '../services/publicError';
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
export function Page({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack: () => void;
  children: React.ReactNode;
}) {
  const ui = useThemeStyles(buildStyles);

  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={ui.root}
      contentContainerStyle={{
        padding: 20,
        paddingTop: insets.top + 12,
        paddingBottom: insets.bottom + 32,
      }}
    >
      <View style={ui.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={onBack}
          style={ui.back}
        >
          <Text style={ui.backText}>‹</Text>
        </Pressable>
        <Text style={ui.title}>{title}</Text>
      </View>
      {children}
    </ScrollView>
  );
}
export function Button({
  title,
  onPress,
  disabled = false,
  busy = false,
  danger = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  danger?: boolean;
}) {
  const ui = useThemeStyles(buildStyles);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={[
        ui.button,
        danger && { backgroundColor: "#B4233A" },
        (disabled || busy) && { opacity: 0.5 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <Text style={ui.buttonText}>{title}</Text>
      )}
    </Pressable>
  );
}
export function Field({
  label,
  value,
  onChangeText,
  multiline = false,
  keyboardType = "default",
  maxLength = 2000,
  secureTextEntry = false,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  multiline?: boolean;
  keyboardType?: "default" | "number-pad";
  maxLength?: number;
  secureTextEntry?: boolean;
}) {
  const { clean } = useAppTheme();
  const ui = useThemeStyles(buildStyles);

  return (
    <View style={{ marginVertical: 8 }}>
      <Text style={ui.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secureTextEntry}
        autoCapitalize={secureTextEntry ? "none" : "sentences"}
        autoCorrect={!secureTextEntry}
        multiline={multiline}
        keyboardType={keyboardType}
        maxLength={maxLength}
        style={[
          ui.input,
          multiline && { minHeight: 100, textAlignVertical: "top" },
        ]}
        placeholderTextColor={clean.text3}
      />
    </View>
  );
}
export function Notice({
  text,
  error = false,
}: {
  text: string;
  error?: boolean;
}) {
  const ui = useThemeStyles(buildStyles);

  return text ? (
    <Text
      accessibilityLiveRegion="polite"
      style={[
        ui.notice,
        error && { color: "#B4233A", backgroundColor: "#FFF0F2" },
      ]}
    >
      {error ? publicError(text) : text}
    </Text>
  ) : null;
}
const buildStyles = ({ clean }: AppPalette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: clean.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 20,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: clean.card,
    alignItems: "center",
    justifyContent: "center",
  },
  backText: { fontSize: 32, color: clean.text },
  title: { fontSize: 25, fontWeight: "900", color: clean.text, flex: 1 },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: clean.text,
    marginBottom: 6,
  },
  input: {
    backgroundColor: clean.card,
    borderWidth: 1,
    borderColor: clean.line,
    borderRadius: 14,
    padding: 14,
    fontSize: 16,
    color: clean.text,
  },
  button: {
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: clean.purple,
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    marginVertical: 6,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#fff",
    textAlign: "center",
  },
  notice: {
    fontSize: 14,
    lineHeight: 21,
    color: clean.text2,
    backgroundColor: clean.purpleSoft,
    padding: 14,
    borderRadius: 14,
    marginVertical: 8,
  },
  card: {
    padding: 16,
    backgroundColor: clean.card,
    borderWidth: 1,
    borderColor: clean.line,
    borderRadius: 18,
    marginVertical: 8,
  },
  heading: {
    fontSize: 18,
    fontWeight: "800",
    color: clean.text,
    marginTop: 18,
    marginBottom: 8,
  },
  text: { fontSize: 14, lineHeight: 21, color: clean.text2 },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    alignItems: "center",
  },
});

export const useScreenStyles = () => useThemeStyles(buildStyles);
