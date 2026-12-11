import { Platform } from "react-native";
import * as Crypto from "expo-crypto";

// Supabase PKCE needs secure randomness AND SHA-256 on native Hermes.
// Never let auth-js fall back to Math.random or a plain-text challenge.
if (Platform.OS !== "web") {
  const runtime = globalThis as any;
  if (!runtime.crypto) runtime.crypto = {};
  if (!runtime.crypto.getRandomValues)
    runtime.crypto.getRandomValues = Crypto.getRandomValues;
  if (!runtime.crypto.subtle) runtime.crypto.subtle = {};
  if (!runtime.crypto.subtle.digest)
    runtime.crypto.subtle.digest = (algorithm: string, data: BufferSource) => {
      if (algorithm !== "SHA-256")
        throw new Error("Unsupported authentication digest");
      return Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data);
    };
}
