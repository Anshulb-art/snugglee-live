import { Platform } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { supabase } from "./supabase";
import { authSettings } from "./signIn";

let inFlight: Promise<boolean> | null = null;

export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== "ios") return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

/** A canceled native sheet returns false; success requires a verified Supabase session. */
export async function signInWithApple(): Promise<boolean> {
  if (inFlight) return inFlight;
  const attempt = authenticate();
  inFlight = attempt;
  try {
    return await attempt;
  } finally {
    if (inFlight === attempt) inFlight = null;
  }
}

async function authenticate(): Promise<boolean> {
  if (!(await isAppleSignInAvailable()))
    throw new Error("Apple sign-in is not available on this device. Please use Google.");

  let settings;
  try {
    settings = await authSettings();
  } catch {
    throw new Error("Unable to connect to sign-in. Check your connection and try again.");
  }
  if (!settings.external?.apple)
    throw new Error("Apple sign-in is unavailable right now. Please try again later.");

  let credential: AppleAuthentication.AppleAuthenticationCredential;
  let rawNonce: string;
  let state: string;
  try {
    // The async native RNG has no Math.random development fallback. Keep the raw
    // nonce only in this attempt; never log or persist either token or nonce.
    const nonceBytes = await Crypto.getRandomBytesAsync(32);
    const stateBytes = await Crypto.getRandomBytesAsync(32);
    rawNonce = hex(nonceBytes);
    state = hex(stateBytes);
    const hashedNonce = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      rawNonce,
      { encoding: Crypto.CryptoEncoding.HEX },
    );
    // Expo passes nonce unchanged to ASAuthorizationAppleIDRequest. Apple receives
    // SHA-256; Supabase hashes the raw nonce below when verifying Apple's JWT.
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
      state,
    });
  } catch (error: unknown) {
    if (errorCode(error) === "ERR_REQUEST_CANCELED") return false;
    throw new Error("Apple sign-in could not start. Please try again.");
  }

  if (!credential.identityToken || credential.state !== state)
    throw new Error("Apple sign-in could not be verified. Please try again.");

  let result;
  try {
    result = await supabase.auth.signInWithIdToken({
      provider: "apple",
      token: credential.identityToken,
      nonce: rawNonce,
    });
  } catch {
    throw new Error("Unable to finish Apple sign-in. Check your connection and try again.");
  }
  const { data, error } = result;
  if (error || !data.session)
    throw new Error("Apple sign-in could not be verified. Please try again.");

  // Apple supplies a name only on the first authorization. Store it as optional
  // auth metadata, without replacing an existing name or a public nickname.
  // Email (including Apple's private relay address) and identity linking belong
  // to Supabase's verified identity flow, never to client-side email matching.
  if (credential.fullName) {
    try {
      const name = AppleAuthentication.formatFullName(credential.fullName).trim();
      const existing = data.user?.user_metadata ?? data.session.user.user_metadata ?? {};
      const metadata: Record<string, string> = {};
      if (name && !existing.full_name) metadata.full_name = name.slice(0, 200);
      if (credential.fullName.givenName && !existing.given_name)
        metadata.given_name = credential.fullName.givenName.slice(0, 100);
      if (credential.fullName.familyName && !existing.family_name)
        metadata.family_name = credential.fullName.familyName.slice(0, 100);
      if (Object.keys(metadata).length) await supabase.auth.updateUser({ data: metadata });
    } catch {
      // Optional name storage must not report a successful authenticated session
      // as a failed sign-in. The user still chooses their nickname in onboarding.
    }
  }
  return true;
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
}

function errorCode(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error &&
    typeof error.code === "string" ? error.code : undefined;
}
