import {
  headers,
  json,
  requestUser,
  readBody,
  serviceClient,
} from "../_shared/http.ts";
import {
  chooseTranslationProvider,
  isProviderNotice,
  readTranslation,
  TRANSLATION_LANGUAGES,
} from "../_shared/translation.ts";
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const { client } = await requestUser(req),
      body = await readBody(req);
    const language = String(body.language || "").toUpperCase();
    if (!TRANSLATION_LANGUAGES.includes(language))
      throw new Error("Choose a supported language");
    const room = body.scope === "room";
    const { data: message, error } = await client
      .from(room ? "room_messages" : "direct_messages")
      .select("id,body")
      .eq("id", body.messageId)
      .single();
    if (error || !message?.body) throw new Error("Message unavailable");
    if (message.body.length > 4000)
      throw new Error("Message is too long to translate");
    const cacheTable = room
      ? "room_message_translations"
      : "message_translations";
    {
      const { data } = await client
        .from(cacheTable)
        .select("translated_body")
        .eq("message_id", message.id)
        .eq("language_code", language.toLowerCase())
        .maybeSingle();
      // An earlier version could cache a provider's error text as a translation.
      if (data && !isProviderNotice(data.translated_body))
        return json({ text: data.translated_body });
    }
    const key = Deno.env.get("DEEPL_API_KEY")?.trim();
    const fallbackUrl = Deno.env.get("TRANSLATION_API_URL")?.trim();
    // Decide where the text may go before reserving quota, so a refusal costs
    // the member nothing. Private messages only go to a configured provider.
    const provider = chooseTranslationProvider(
      room ? "room" : "direct",
      language,
      message.body,
      {
        deeplKey: key,
        fallbackUrl,
        publicFallback: Deno.env.get("TRANSLATION_PUBLIC_FALLBACK"),
      },
    );
    const quota = await client.rpc("reserve_provider_usage", {
      p_scope: "translation",
    });
    if (quota.error) throw quota.error;
    const target=language==="FIL"?"tl":language.toLowerCase();
    const endpoint = provider === "mymemory"
      ? "https://api.mymemory.translated.net/get?q="+encodeURIComponent(message.body)+"&langpair=autodetect%7C"+encodeURIComponent(target)
      : provider === "configured" ? fallbackUrl! : key!.endsWith(":fx")
      ? "https://api-free.deepl.com/v2/translate"
      : "https://api.deepl.com/v2/translate";
    const result = await fetch(endpoint, {
      method: provider === "mymemory" ? "GET" : "POST",
      headers: provider === "mymemory" ? {} : provider === "configured" ? {"Content-Type":"application/json",...(Deno.env.get("TRANSLATION_API_KEY")?{"Authorization":"Bearer "+Deno.env.get("TRANSLATION_API_KEY")}:{})} : {Authorization: "DeepL-Auth-Key " + key,"Content-Type": "application/json"},
      body: provider === "mymemory" ? undefined : JSON.stringify(provider === "configured" ? {q:message.body,source:"auto",target,format:"text"} : { text: [message.body], target_lang: language }),
      signal: AbortSignal.timeout(12000),
    });
    if (!result.ok)
      throw new Error(
        "Translation provider is unavailable for this language. Try again later.",
      );
    // Throws for an empty answer or a provider notice, so neither is cached.
    const text = readTranslation(provider, await result.json());
    {
      const saved = await serviceClient()
        .from(cacheTable)
        .upsert(
          {
            message_id: message.id,
            language_code: language.toLowerCase(),
            translated_body: text,
            provider,
          },
          { onConflict: "message_id,language_code" },
        );
      if (saved.error) throw saved.error;
    }
    return json({ text });
  } catch (e) {
    return json(
      { error: e instanceof Error ? e.message : "Translation failed" },
      400,
    );
  }
});
