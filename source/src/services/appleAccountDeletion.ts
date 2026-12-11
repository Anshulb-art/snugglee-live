import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { isAppleSignInAvailable } from "./appleSignIn";

export type AppleDeletionAuthorization = { authorizationCode: string; nonce: string };

/** Reauthorize without replacing the current Supabase session or linking accounts. */
export async function authorizeAppleAccountDeletion(
  expectedSubjects: string[],
): Promise<AppleDeletionAuthorization | null> {
  if (!(await isAppleSignInAvailable()))
    throw new Error("Confirm this Apple-linked account on an iPhone, or contact support for account deletion.");
  if (!expectedSubjects.length)
    throw new Error("We could not verify this account’s Apple identity. Contact support for account deletion.");

  let credential: AppleAuthentication.AppleAuthenticationCredential;
  let nonce: string;
  let state: string;
  try {
    const bytes = await Crypto.getRandomBytesAsync(64);
    const hex = (value: Uint8Array) => Array.from(value, b => b.toString(16).padStart(2, "0")).join("");
    nonce = hex(bytes.slice(0, 32));
    state = hex(bytes.slice(32));
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [],
      nonce: await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce, { encoding: Crypto.CryptoEncoding.HEX }),
      state,
    });
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ERR_REQUEST_CANCELED")
      return null;
    throw new Error("Apple confirmation could not start. Your account has not been deleted. Please try again.");
  }
  if (credential.state !== state || !expectedSubjects.includes(credential.user))
    throw new Error("Use the Apple account linked to this Snugglee account. Your account has not been deleted.");
  if (!credential.authorizationCode)
    throw new Error("Apple did not confirm account deletion. Please try again.");
  return { authorizationCode: credential.authorizationCode, nonce };
}
