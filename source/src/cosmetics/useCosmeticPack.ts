import { useCallback, useEffect, useRef, useState } from "react";
import { readPreferences, useCosmeticPreferences, useEffectQuality } from "./preferences";
import { loadPack, pinPack, removePack } from "./storage";

type State = { id: string | null; uris: readonly string[] | null; status:"ready"|"loading"|"fallback" };
export function useCosmeticPack(request: string | null) {
  const quality = useEffectQuality(!!request?.startsWith("film/"));
  const prefs = useCosmeticPreferences(!!request);
  const id = request?.startsWith("film/") && quality === "standard" ? null : request;
  const [state, set] = useState<State>({id:null, uris:null, status:"fallback"});
  const active = useRef(id);
  active.current = id;
  const invalidate = useCallback(() => {
    if (!id || id !== active.current) return;
    set({id, uris:null, status:"fallback"});
    void removePack(id).catch(() => {});
  }, [id]);

  useEffect(() => {
    if (!id) {
      set(previous => previous.id === null ? previous : {id:null, uris:null, status:"fallback"});
      return;
    }
    active.current = id;
    let alive = true;
    const controller = new AbortController();
    let release: (() => void) | undefined;
    set({id, uris:null, status:"loading"});
    void readPreferences().then(async actual => {
      if (!alive) return;
      if (id.startsWith("film/") && actual.quality === "standard") {
        set({id, uris:null, status:"fallback"});
        return;
      }
      const uris = await loadPack(id, controller.signal);
      if (!alive) return;
      if (uris) release = pinPack(id);
      set({id, uris, status:uris ? "ready" : "fallback"});
    }).catch(() => {
      if (alive) set({id, uris:null, status:"fallback"});
    });
    return () => {
      alive = false;
      active.current = null;
      release?.();
      controller.abort();
    };
  }, [id, prefs.dataSaver, prefs.wifiOnly]);
  if (!id) return { uris:null, status:"fallback" as const, invalidate };
  if (state.id !== id) return { uris:null, status:"loading" as const, invalidate };
  return { uris:state.uris, status:state.status, invalidate };
}
