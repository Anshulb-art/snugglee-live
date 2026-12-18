import { useEffect, useRef, useState } from "react";
import { supabase } from "../services/supabase";

type Levels = { user?: number; host?: number; gifter?: number };
type Results = ReadonlyMap<string, Levels | undefined>;
const empty: Results = new Map();
export function confirmedLevel(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 100
    ? value : undefined;
}

// Only live authors need badges. Share one cache and one request per visit.
// Missing rows are cached too. A successful omission is a visibility decision.
export function useChatLevels(roomId: string, scope: string, authors: string[]) {
  const key = scope ? [...new Set(authors)].sort().join(",") : "";
  const [results, setResults] = useState<{ scope: string; levels: Results }>();
  const change = useRef<(key: string) => void>(() => {});
  useEffect(() => {
    setResults(undefined);
    if (!scope) return;
    let live = true;
    const present = new Map<string, symbol>();
    const cache = new Map<string, Levels | undefined>();
    let pending: AbortController | undefined;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    let poll: ReturnType<typeof setInterval> | undefined;

    function publish() {
      setResults({ scope, levels: new Map(cache) });
    }
    async function read(refresh = false) {
      if (!live || pending) return;
      const waiting = [...present.keys()].filter(id => refresh || !cache.has(id));
      if (!waiting.length) return;
      const abort = pending = new AbortController();
      const tokens = new Map(present);
      try {
        for (let i = 0; i < waiting.length; i += 40) {
          const ids = waiting.slice(i, i + 40).filter(id => present.get(id) === tokens.get(id));
          if (!ids.length) continue;
          const batch = new Map<string, Levels>();
          const timer = deadline = setTimeout(() => abort.abort(), 12000);
          try {
            const { data, error } = await supabase.rpc("room_member_levels", {
              p_room_id: roomId, p_members: ids,
            }).abortSignal(abort.signal);
            if (!error && !abort.signal.aborted) {
              for (const row of data ?? []) {
                if (row && ids.includes(row.user_id)) batch.set(row.user_id, {
                  user: confirmedLevel(row.user_level),
                  host: confirmedLevel(row.host_level),
                  gifter: confirmedLevel(row.gifter_level),
                });
              }
            }
          } catch {
            // Voice and messages stay available even when badges cannot load.
          } finally {
            clearTimeout(timer);
          }
          if (!live || pending !== abort) return;
          for (const id of ids) {
            if (present.get(id) === tokens.get(id)) cache.set(id, batch.get(id));
          }
          publish();
          if (abort.signal.aborted) break;
        }
      } finally {
        if (pending === abort) {
          pending = undefined;
          // Cover new authors who arrived while the previous batch was pending.
          if (!abort.signal.aborted) void read();
        }
      }
    }

    change.current = next => {
      const ids = new Set(next ? next.split(",") : []);
      for (const id of present.keys()) {
        if (ids.has(id)) continue;
        present.delete(id);
        cache.delete(id);
      }
      for (const id of ids) if (!present.has(id)) present.set(id, Symbol());
      publish();
      if (!present.size) {
        clearInterval(poll);
        poll = undefined;
        clearTimeout(deadline);
        pending?.abort();
        pending = undefined;
      } else {
        if (!poll) poll = setInterval(() => void read(true), 30000);
        void read();
      }
    };
    return () => {
      live = false;
      change.current = () => {};
      clearInterval(poll);
      clearTimeout(deadline);
      pending?.abort();
    };
  }, [roomId, scope]);
  useEffect(() => { change.current(key); }, [roomId, scope, key]);
  return key && results?.scope === scope ? results.levels : empty;
}
