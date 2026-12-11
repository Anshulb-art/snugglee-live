import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "./supabase";
const tokenKey = "snugglee.push.registration";
const preferenceKey = (userId: string) => "snugglee.push.enabled." + userId;
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});
export async function registerNotifications(
  userId: string,
  askPermission = false,
) {
  if (
    !askPermission &&
    (await AsyncStorage.getItem(preferenceKey(userId))) === "false"
  )
    return false;
  if (!Device.isDevice) return false;
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ||
    Constants.easConfig?.projectId;
  if (!projectId) {
    if (askPermission)
      throw new Error(
        "Notifications will be available in the configured release build.",
      );
    return false;
  }
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync("default", {
      name: "Snugglee activity",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && askPermission)
    permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) {
    if (askPermission)
      throw new Error(
        "Enable notifications in your phone settings to receive alerts.",
      );
    return false;
  }
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const { error } = await supabase
    .from("device_push_tokens")
    .upsert(
      {
        user_id: userId,
        token,
        platform: Platform.OS,
        active: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "token" },
    );
  if (error)
    throw new Error(
      "Could not register notifications. Please sign out and sign in again.",
    );
  await AsyncStorage.setItem(tokenKey, JSON.stringify({ userId, token }));
  await AsyncStorage.setItem(preferenceKey(userId), "true");
  return true;
}
export async function unregisterNotifications(userId: string, disable = false) {
  if (disable) await AsyncStorage.setItem(preferenceKey(userId), "false");
  const stored = await AsyncStorage.getItem(tokenKey);
  if (!stored) return;
  const current = JSON.parse(stored);
  if (current.userId !== userId) return;
  const { error } = await supabase
    .from("device_push_tokens")
    .delete()
    .eq("user_id", userId)
    .eq("token", current.token);
  if (error) throw error;
  await AsyncStorage.removeItem(tokenKey);
}
