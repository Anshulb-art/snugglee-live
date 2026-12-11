import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from "npm:jose@6.2.12";

const APPLE_ISSUER = "https://appleid.apple.com";
const appleKeys = createRemoteJWKSet(new URL(`${APPLE_ISSUER}/auth/keys`), {
  timeoutDuration: 5000,
  cooldownDuration: 30000,
  cacheMaxAge: 600000,
});
type AppleUser = {
  identities?: { provider: string; identity_data?: Record<string, unknown> }[];
  app_metadata?: Record<string, unknown>;
};
type Config = { clientId: string; teamId: string; keyId: string; privateKey: string };
export class AccountDeletionError extends Error {}

export function requiresAppleRevocation(user: AppleUser): boolean {
  return Boolean(user.identities?.some(identity => identity.provider === "apple") ||
    user.app_metadata?.provider === "apple" ||
    (Array.isArray(user.app_metadata?.providers) && user.app_metadata.providers.includes("apple")));
}

export function assertAppleRevocationConfigured(): void { readConfig(); }

/**
 * All identity data must come from Supabase auth.getUser(), never the request body.
 * No profile/storage/account mutation may precede this call's successful completion.
 */
export async function revokeAppleAccountAuthorization(user: AppleUser, input: unknown): Promise<void> {
  const subjects = user.identities?.filter(identity => identity.provider === "apple")
    .map(identity => identity.identity_data?.sub)
    .filter((subject): subject is string => typeof subject === "string" && subject.length > 0) ?? [];
  if (!subjects.length)
    throw new AccountDeletionError("The linked Apple identity could not be verified. Contact support for account deletion.");
  if (!input || typeof input !== "object")
    throw new AccountDeletionError("Confirm with your linked Apple account before deleting this account.");
  const proof = input as Record<string, unknown>;
  if (typeof proof.authorizationCode !== "string" || !proof.authorizationCode.trim() || proof.authorizationCode.length > 4096 ||
      typeof proof.nonce !== "string" || !/^[a-f0-9]{64}$/.test(proof.nonce))
    throw new AccountDeletionError("Apple confirmation is invalid. Your account has not been deleted. Please try again.");

  const config = readConfig();
  let clientSecret: string;
  try {
    const key = await importPKCS8(config.privateKey, "ES256");
    const now = Math.floor(Date.now() / 1000);
    clientSecret = await new SignJWT({})
      .setProtectedHeader({ alg: "ES256", kid: config.keyId })
      .setIssuer(config.teamId).setSubject(config.clientId).setAudience(APPLE_ISSUER)
      .setIssuedAt(now).setExpirationTime(now + 300).sign(key);
  } catch {
    throw new AccountDeletionError("Apple account deletion is not configured correctly. Contact support; your account has not been deleted.");
  }

  let tokens: Record<string, unknown>;
  try {
    const response = await applePost("token", {
      client_id: config.clientId, client_secret: clientSecret,
      code: proof.authorizationCode, grant_type: "authorization_code",
    });
    if (response.status !== 200) throw new Error("Token exchange rejected");
    tokens = await response.json();
    if (!tokens || tokens.error || typeof tokens.id_token !== "string") throw new Error("No verified token");
  } catch {
    throw new AccountDeletionError("Apple confirmation expired or could not be verified. Your account has not been deleted. Please try again.");
  }

  try {
    const { payload } = await jwtVerify(tokens.id_token as string, appleKeys, {
      issuer: APPLE_ISSUER, audience: config.clientId, algorithms: ["RS256"],
      maxTokenAge: "5m", clockTolerance: 30,
      requiredClaims: ["iss", "aud", "sub", "iat", "exp", "nonce"],
    });
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(proof.nonce));
    const expectedNonce = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
    if (!payload.sub || !subjects.includes(payload.sub) || payload.nonce !== expectedNonce)
      throw new Error("Identity mismatch");
  } catch {
    throw new AccountDeletionError("Apple confirmation does not match this Snugglee account. Your account has not been deleted.");
  }

  const hasRefresh = typeof tokens.refresh_token === "string" && tokens.refresh_token.length > 0;
  const token = hasRefresh ? tokens.refresh_token : tokens.access_token;
  if (typeof token !== "string" || !token)
    throw new AccountDeletionError("Apple did not provide authorization to revoke. Your account has not been deleted. Please try again.");
  try {
    const response = await applePost("revoke", {
      client_id: config.clientId, client_secret: clientSecret,
      token, token_type_hint: hasRefresh ? "refresh_token" : "access_token",
    });
    if (response.status !== 200) throw new Error("Revocation rejected");
    const body = await response.text();
    if (body.trim() && JSON.parse(body).error) throw new Error("Revocation rejected");
  } catch {
    throw new AccountDeletionError("Apple access could not be revoked. Your account has not been deleted. Please try again or contact support.");
  }
}

function readConfig(): Config {
  const config = {
    clientId: Deno.env.get("APPLE_CLIENT_ID")?.trim() ?? "",
    teamId: Deno.env.get("APPLE_TEAM_ID")?.trim() ?? "",
    keyId: Deno.env.get("APPLE_KEY_ID")?.trim() ?? "",
    privateKey: Deno.env.get("APPLE_PRIVATE_KEY")?.replace(/\\n/g, "\n").trim() ?? "",
  };
  if (!/^[A-Za-z0-9][A-Za-z0-9.-]{2,254}$/.test(config.clientId) ||
      !/^[A-Z0-9]{10}$/.test(config.teamId) || !/^[A-Z0-9]{10}$/.test(config.keyId) ||
      !config.privateKey.startsWith("-----BEGIN PRIVATE KEY-----") ||
      !config.privateKey.endsWith("-----END PRIVATE KEY-----"))
    throw new AccountDeletionError("Apple account deletion is unavailable until server setup is complete. Contact support for deletion help; your account has not been deleted.");
  return config;
}

async function applePost(endpoint: "token" | "revoke", fields: Record<string, string>): Promise<Response> {
  // Fixed Apple endpoints prevent request-controlled URLs or secret forwarding.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${APPLE_ISSUER}/auth/${endpoint}`, {
      method: "POST", redirect: "error", signal: controller.signal,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields),
    });
    // Read the body while the timeout remains active; preserve it for the caller.
    const body = await response.text();
    if (body.length > 32768) throw new Error("Unexpected Apple response");
    return new Response(body || null, { status: response.status, headers: response.headers });
  } finally { clearTimeout(timeout); }
}

