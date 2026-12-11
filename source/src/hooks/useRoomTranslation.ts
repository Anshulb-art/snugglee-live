import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { supabase } from "../services/supabase";
import { edgeAction } from "../services/release";
export function useRoomTranslation(
  roomId: string,
  userId: string,
  messages: { id: string; user_id: string; body: string }[],
) {
  const [preferences, setPreferences] = useState({
      automatic: false,
      language: "en",
    }),
    [texts, setTexts] = useState<Record<string, string>>({});
  const attempted = useRef(new Set<string>()),
    mounted = useRef(true),
    automaticFailed = useRef(false);
  useEffect(() => {
    mounted.current = true;
    attempted.current.clear();
    automaticFailed.current = false;
    setTexts({});
    return () => {
      mounted.current = false;
    };
  }, [roomId, userId]);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (userId)
        void supabase
          .from("user_preferences")
          .select("translate_room_messages,translation_language_code")
          .eq("user_id", userId)
          .maybeSingle()
          .then(({ data }) => {
            if (active && data)
              setPreferences({
                automatic: !!data.translate_room_messages,
                language: data.translation_language_code || "en",
              });
          });
      return () => {
        active = false;
      };
    }, [userId]),
  );
  const translate = useCallback(
    async (id: string) => {
      const key = preferences.language + ":" + id;
      const result = await edgeAction<{ text: string }>("translate-message", {
        scope: "room",
        messageId: id,
        language: preferences.language,
      });
      if (mounted.current) setTexts((old) => ({ ...old, [key]: result.text }));
      return result.text;
    },
    [preferences.language],
  );
  const ids = messages
    .slice(-12)
    .filter((m) => m.user_id !== userId)
    .map((m) => m.id)
    .join(",");
  useEffect(() => {
    if (!preferences.automatic || automaticFailed.current) return;
    let cancelled = false;
    void (async () => {
      for (const id of ids.split(",").filter(Boolean)) {
        if (cancelled) break;
        const key = preferences.language + ":" + id;
        if (attempted.current.has(key)) continue;
        attempted.current.add(key);
        try {
          await translate(id);
        } catch {
          automaticFailed.current = true;
          break;
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ids, preferences, translate]);
  return {
    text: (id: string) => texts[preferences.language + ":" + id],
    translate,
  };
}
