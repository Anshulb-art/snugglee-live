import { PermissionsAndroid, Platform } from "react-native";

let pending: Promise<boolean> | null = null;

/** Request capture permission without reconfiguring the active Agora audio session. */
export async function ensureMicrophonePermission(purpose: "room" | "game" = "room"): Promise<boolean> {
  if (pending) return pending;
  const request = (async () => {
    if (Platform.OS === "ios") {
      const audio = await import("expo-audio");
      const permission = await audio.getRecordingPermissionsAsync();
      if (permission.granted) return true;
      if (!permission.canAskAgain) return false;
      return (await audio.requestRecordingPermissionsAsync()).granted;
    }
    if (Platform.OS === "android") {
      const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
        title: "Snugglee microphone access",
        message: purpose === "game" ? "Allow your microphone to talk with the other players." : "Allow your microphone to speak from a microphone seat in this room.",
        buttonPositive: "Allow", buttonNegative: "Not now",
      });
      return result === PermissionsAndroid.RESULTS.GRANTED;
    }
    return false;
  })();
  pending = request;
  try { return await request; }
  finally { if (pending === request) pending = null; }
}
