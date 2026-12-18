import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { supabase } from "../services/supabase";

type Presence = Set<string> & { offline: Set<string> };
export function visiblePresence(rows: { user_id: string; last_seen_at: string }[], now: number): Presence {
  const result = Object.assign(new Set<string>(), { offline: new Set<string>() });
  for (const row of rows) {
    const seen = Date.parse(row.last_seen_at);
    if (!Number.isFinite(seen)) continue;
    if (seen > now - 120000) result.add(row.user_id);
    else result.offline.add(row.user_id);
  }
  return result;
}

const empty = visiblePresence([], 0);
export function useOnlineUsers(ids: (string | undefined)[]) {
  const key = [...new Set(ids.filter(Boolean) as string[])].sort().join(",");
  const [sample, setSample] = useState<{ key: string; visible: Presence }>();
  useEffect(() => {
    setSample(undefined);
    if (!key) return;
    let active = true;
    let request: AbortController | undefined;
    const load = async () => {
      request?.abort();
      const current = request = new AbortController();
      const deadline = setTimeout(() => current.abort(), 12000);
      let visible = empty;
      try {
        // The visibility policy can omit rows. Missing or failed reads remain unknown.
        const { data, error } = await supabase.from("visible_user_presence")
          .select("user_id,last_seen_at").in("user_id", key.split(",")).abortSignal(current.signal);
        if (!error && !current.signal.aborted) visible = visiblePresence(data ?? [], Date.now());
      } catch {
        // Unknown presence never changes the profile photo or account state.
      } finally {
        clearTimeout(deadline);
        if (active && current === request) setSample({ key, visible });
      }
    };
    void load();
    const timer = setInterval(() => { if (AppState.currentState === "active") void load(); }, 30000);
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") void load();
      else { request?.abort(); request = undefined; setSample(undefined); }
    });
    return () => { active = false; clearInterval(timer); listener.remove(); request?.abort(); };
  }, [key]);
  return sample?.key === key ? sample.visible : empty;
}
