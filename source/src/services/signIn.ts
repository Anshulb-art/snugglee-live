import AsyncStorage from "@react-native-async-storage/async-storage";
import { Linking, Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "./supabase";

export const PHONE_LOGIN_ENABLED = false;

export const AUTH_CALLBACK = "snugglee://auth/callback";
const pendingKey = "snugglee.oauth.pending.v1";
const lifetime = 15 * 60 * 1000;
let opening = false;
let exchange: { code: string; promise: Promise<boolean> } | null = null;
WebBrowser.maybeCompleteAuthSession();

export function parseAuthCallback(url: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== "snugglee:" ||
    parsed.host !== "auth" ||
    parsed.pathname !== "/callback" ||
    parsed.username ||
    parsed.password ||
    parsed.hash
  )
    return null;
  const code = parsed.searchParams.get("code");
  const flowId = parsed.searchParams.get("sb_flow_id");
  if (
    parsed.searchParams.getAll("code").length > 1 ||
    (flowId && !/^[a-zA-Z0-9_-]{8,64}$/.test(flowId))
  )
    return null;
  return {
    code,
    flowId,
    failed:
      parsed.searchParams.has("error") || parsed.searchParams.has("error_code"),
  };
}

export async function completeGoogleSignIn(url: string): Promise<boolean> {
  const callback = parseAuthCallback(url);
  if (!callback) return false;
  if (callback.code && exchange?.code === callback.code)
    return exchange.promise;
  const raw = await AsyncStorage.getItem(pendingKey);
  let pending: { startedAt: number; flowId: string | null } | null = null;
  try {
    pending = raw ? JSON.parse(raw) : null;
  } catch {
    await AsyncStorage.removeItem(pendingKey);
    return false;
  }
  if (
    !pending ||
    Date.now() - pending.startedAt > lifetime ||
    pending.startedAt > Date.now() ||
    pending.flowId !== callback.flowId
  )
    return false;
  if (callback.failed || !callback.code) {
    await AsyncStorage.removeItem(pendingKey);
    throw new Error("Google sign-in was not completed. Please try again.");
  }
  // Recheck after the storage await: browser and Linking can deliver the same URL.
  if (exchange?.code === callback.code) return exchange.promise;
  const code = callback.code;
  const promise = (async () => {
    try {
      const { data, error } = await supabase.auth.exchangeCodeForSession(
        code,
        callback.flowId ? { flowId: callback.flowId } : undefined,
      );
      if (error || !data.session)
        throw new Error(
          "This sign-in link expired or could not be verified. Please try again.",
        );
      return true;
    } finally {
      await AsyncStorage.removeItem(pendingKey);
    }
  })();
  exchange = { code, promise };
  return promise;
}

export async function signInWithGoogle(options: { browser?: boolean } = {}) {
  if (opening) return;
  if (Platform.OS === "web")
    throw new Error("Open the installed Snugglee app to sign in with Google.");
  opening = true;
  try {
    const settings = await authSettings();
    if (!settings.external?.google)
      throw new Error(
        "Google sign-in is not available yet. Please try again later.",
      );
    const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
    if (Platform.OS === "android" && webClientId && !options.browser) {
      const { signInWithDeviceGoogle } = await import("./googleDeviceSignIn");
      await signInWithDeviceGoogle(webClientId);
      return;
    }
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: AUTH_CALLBACK,
        skipBrowserRedirect: true,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error || !data.url)
      throw new Error(
        "Google sign-in is unavailable right now. Please try again shortly.",
      );
    const authURL = new URL(data.url);
    if (
      authURL.searchParams.get("code_challenge_method")?.toLowerCase() !==
      "s256"
    )
      throw new Error("Secure sign-in could not start. Please update the app.");
    const redirect = parseAuthCallback(
      authURL.searchParams.get("redirect_to") || "",
    );
    if (!redirect) throw new Error("The sign-in return address is invalid.");
    exchange = null;
    await AsyncStorage.setItem(
      pendingKey,
      JSON.stringify({ startedAt: Date.now(), flowId: redirect.flowId }),
    );
    const result = await WebBrowser.openAuthSessionAsync(
      data.url,
      AUTH_CALLBACK,
    );
    if (result.type === "success") {
      if (!(await completeGoogleSignIn(result.url)))
        throw new Error(
          "The sign-in link could not be verified. Please try again.",
        );
    } else if (!exchange) await AsyncStorage.removeItem(pendingKey);
  } finally {
    opening = false;
  }
}

export function listenForAuthCallbacks(onError: (message: string) => void) {
  let active = true;
  const handle = (url: string | null) => {
    if (url)
      void completeGoogleSignIn(url).catch(() => {
        if (active)
          onError("Google sign-in could not finish. Please try again.");
      });
  };
  const listener = Linking.addEventListener("url", ({ url }) => handle(url));
  void Linking.getInitialURL()
    .then(handle)
    .catch(() => {});
  return () => {
    active = false;
    listener.remove();
  };
}

export async function authSettings() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(
      `${process.env.EXPO_PUBLIC_SUPABASE_URL}/auth/v1/settings`,
      {
        headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
        signal: controller.signal,
      },
    );
    if (!response.ok)
      throw new Error("Sign-in is unavailable. Please try again.");
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}
export async function sendPhoneCode(phone: string) {
  if (!PHONE_LOGIN_ENABLED)
    throw new Error("Phone sign-in is paused in this release. Please continue with Google.");
  if (!/^\+[1-9]\d{7,14}$/.test(phone))
    throw new Error(
      "Enter your full phone number, including the country code.",
    );
  const settings = await authSettings();
  // Never silently send through the retired Twilio route.
  if (
    !settings.external?.phone ||
    !["vonage", "messagebird", "textlocal"].includes(settings.sms_provider)
  )
    throw new Error(
      "Phone sign-in is being updated. Please use Google sign-in or try again later.",
    );
  const { error } = await supabase.auth.signInWithOtp({ phone });
  if (error) throw error;
}
