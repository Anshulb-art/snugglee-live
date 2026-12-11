import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";

/** Resolve the current visit against the server clock; never fall back to old history. */
export function useRoomVisitStart(roomId: string, userId: string, visitId?: string) {
  const [result, setResult] = useState<{ key: string; startedAt: string | null; error: string }>({ key: "", startedAt: null, error: "" });
  const key = `${roomId}:${userId}:${visitId ?? ""}`;
  useEffect(() => {
    let active = true, inflight = false, resolved = false;
    let abort: AbortController | undefined;
    let requestDeadline: ReturnType<typeof setTimeout> | undefined;
    setResult({ key, startedAt: null, error: "" });
    if (!roomId || !userId || !visitId) return;
    const load = async () => {
      if (!active || inflight || resolved) return;
      inflight = true;
      const request = new AbortController();
      abort = request;
      const deadline = setTimeout(() => request.abort(), 15000);
      requestDeadline = deadline;
      try {
        const { data, error } = await supabase.from("room_visits")
          .select("started_at")
          .eq("id", visitId).eq("room_id", roomId).eq("user_id", userId)
          .abortSignal(request.signal).maybeSingle();
        if (!active) return;
        if (error) throw error;
        if (!data?.started_at || !Number.isFinite(Date.parse(data.started_at)))
          throw new Error("Room chat is reconnecting. Please try again shortly.");
        resolved = true;
        setResult({ key, startedAt: data.started_at, error: "" });
      } catch (e: any) {
        if (active) setResult({ key, startedAt: null, error: e.message || "Room chat is reconnecting…" });
      } finally { clearTimeout(deadline); inflight = false; }
    };
    void load();
    const retry = setInterval(() => void load(), 8000);
    return () => { active = false; abort?.abort(); clearTimeout(requestDeadline); clearInterval(retry); };
  }, [key, roomId, userId, visitId]);
  return result.key === key ? result : { key, startedAt: null, error: "" };
}
