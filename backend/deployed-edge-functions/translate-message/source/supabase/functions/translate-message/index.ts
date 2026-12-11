import {
  headers,
  json,
  requestUser,
  readBody,
  serviceClient,
} from "../_shared/http.ts";
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const { client } = await requestUser(req),
      body = await readBody(req);
    const language = String(body.language || "").toUpperCase();
    if (
      !["EN", "TL", "FIL", "DE", "HI", "AR", "ID", "ES", "FR", "PT", "TR", "RU"].includes(
        language,
      )
    )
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
      if (data) return json({ text: data.translated_body });
    }
    const key = Deno.env.get("DEEPL_API_KEY");
    const fallbackUrl = Deno.env.get("TRANSLATION_API_URL");
    const quota = await client.rpc("reserve_provider_usage", {
      p_scope: "translation",
    });
    if (quota.error) throw quota.error;
    const configuredFallback=(language==="TL"||language==="FIL"||!key)&&!!fallbackUrl;
    const publicFallback=!key&&!fallbackUrl;
    const useFallback=configuredFallback||publicFallback;
    const target=language==="FIL"?"tl":language.toLowerCase();
    const endpoint = publicFallback
      ? "https://api.mymemory.translated.net/get?q="+encodeURIComponent(message.body)+"&langpair=autodetect%7C"+encodeURIComponent(target)
      : useFallback ? fallbackUrl! : key!.endsWith(":fx")
      ? "https://api-free.deepl.com/v2/translate"
      : "https://api.deepl.com/v2/translate";
    const result = await fetch(endpoint, {
      method: publicFallback ? "GET" : "POST",
      headers: publicFallback ? {} : useFallback ? {"Content-Type":"application/json",...(Deno.env.get("TRANSLATION_API_KEY")?{"Authorization":"Bearer "+Deno.env.get("TRANSLATION_API_KEY")}:{})} : {Authorization: "DeepL-Auth-Key " + key,"Content-Type": "application/json"},
      body: publicFallback ? undefined : JSON.stringify(useFallback ? {q:message.body,source:"auto",target,format:"text"} : { text: [message.body], target_lang: language }),
      signal: AbortSignal.timeout(12000),
    });
    if (!result.ok)
      throw new Error(
        "Translation provider is unavailable for this language. Try again later.",
      );
    const data = await result.json(),
      text = publicFallback ? data.responseData?.translatedText : useFallback ? (data.translatedText??data.translation) : data.translations?.[0]?.text;
    if (typeof text !== "string" || !text.trim())
      throw new Error("No translation was returned");
    {
      const saved = await serviceClient()
        .from(cacheTable)
        .upsert(
          {
            message_id: message.id,
            language_code: language.toLowerCase(),
            translated_body: text,
            provider: publicFallback ? "mymemory" : useFallback ? "configured" : "deepl",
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

