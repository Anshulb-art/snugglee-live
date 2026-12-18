// Decides which service may translate a message and reads its answer.
// Pure functions: no network, secrets or database access.

export type TranslationScope = "room" | "direct";
export type TranslationProvider = "deepl" | "configured" | "mymemory";
export type TranslationSettings = {
  /** DEEPL_API_KEY */
  deeplKey?: string;
  /** TRANSLATION_API_URL, a self-hosted or contracted service. */
  fallbackUrl?: string;
  /** TRANSLATION_PUBLIC_FALLBACK. Only "rooms" enables the keyless public service. */
  publicFallback?: string;
};

export const TRANSLATION_LANGUAGES = [
  "EN", "TL", "FIL", "DE", "HI", "AR", "ID", "ES", "FR", "PT", "TR", "RU",
];

// The keyless public service accepts at most 500 bytes per request.
export const PUBLIC_FALLBACK_MAX_BYTES = 500;

// It also reports quota and length problems as the "translation" of an
// otherwise successful reply. These must never be shown or cached as one.
const PROVIDER_NOTICE =
  /^\s*(MYMEMORY WARNING|QUERY LENGTH LIMIT EXCEEDED|INVALID (LANGUAGE PAIR|SOURCE LANGUAGE|TARGET LANGUAGE|EMAIL)|PLEASE SELECT TWO DISTINCT LANGUAGES|NO QUERY SPECIFIED)/i;
export const isProviderNotice = (text: string) => PROVIDER_NOTICE.test(text);

export function chooseTranslationProvider(
  scope: TranslationScope,
  language: string,
  text: string,
  settings: TranslationSettings,
): TranslationProvider {
  const key = settings.deeplKey?.trim(),
    url = settings.fallbackUrl?.trim();
  if ((language === "TL" || language === "FIL" || !key) && url) return "configured";
  if (key) return "deepl";
  // No contracted provider is configured. Private messages are never sent to
  // a public service, and room chat only when the operator has opted in.
  if (scope !== "room")
    throw new Error("Translation of private messages is not available yet.");
  if (settings.publicFallback?.trim().toLowerCase() !== "rooms")
    throw new Error("Translation is not available yet.");
  if (new TextEncoder().encode(text).length > PUBLIC_FALLBACK_MAX_BYTES)
    throw new Error("Message is too long to translate");
  return "mymemory";
}

export function readTranslation(provider: TranslationProvider, data: any): string {
  let text: unknown;
  if (provider === "mymemory") {
    if (Number(data?.responseStatus) !== 200 || data?.quotaFinished === true)
      throw new Error("Translation provider is unavailable for this language. Try again later.");
    text = data?.responseData?.translatedText;
    if (typeof text === "string" && isProviderNotice(text))
      throw new Error("Translation provider is unavailable for this language. Try again later.");
  } else if (provider === "configured") {
    text = data?.translatedText ?? data?.translation;
  } else {
    text = data?.translations?.[0]?.text;
  }
  if (typeof text !== "string" || !text.trim())
    throw new Error("No translation was returned");
  return text;
}
