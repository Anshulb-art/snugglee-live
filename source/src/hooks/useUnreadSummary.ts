import { useCallback, useMemo, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { supabase } from "../services/supabase";
import { useAuth } from "../context/AuthContext";

export type UnreadSummary = {
  directUnread: number;
  systemUnread: number;
  messageUnread: number;
  bagUnread: number;
};
const empty: UnreadSummary = {
  directUnread: 0,
  systemUnread: 0,
  messageUnread: 0,
  bagUnread: 0,
};

// Tabs and profile share one foreground poll and one in-flight read per user.
function createSummaryStore(userId: string) {
  let summary = empty;
  let generation = 0;
  let inFlight: Promise<void> | null = null;
  let stop: (() => void) | undefined;
  let requestGeneration = 0;
  let catchUp = false;
  const listeners = new Set<() => void>();
  const getSnapshot = () => summary;
  const refresh = () => {
    if (!listeners.size || AppState.currentState !== "active")
      return Promise.resolve();
    if (inFlight) {
      if (requestGeneration !== generation) catchUp = true;
      return inFlight;
    }
    const ticket = generation;
    requestGeneration = ticket;
    const work = Promise.resolve().then(async () => {
      // A queued read can outlive its last consumer or a foreground epoch.
      if (ticket !== generation || !listeners.size || AppState.currentState !== "active") return;
      const { data, error } = await supabase.rpc("unread_summary");
      if (ticket !== generation || !listeners.size || AppState.currentState !== "active" || error || !data) return;
      const next = data as UnreadSummary;
      if (summary.directUnread === next.directUnread &&
          summary.systemUnread === next.systemUnread &&
          summary.messageUnread === next.messageUnread &&
          summary.bagUnread === next.bagUnread) return;
      summary = next;
      listeners.forEach((listener) => listener());
    });
    inFlight = work;
    const finish = () => {
      if (inFlight !== work) return;
      inFlight = null;
      if (catchUp) {
        catchUp = false;
        void refresh().catch(() => {});
      }
    };
    void work.then(finish, finish);
    return work;
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    if (listeners.size === 1) {
      const poll = () => { void refresh().catch(() => {}); };
      const timer = setInterval(poll, 15000);
      const app = AppState.addEventListener("change", (state) => {
        if (state === "active") poll();
        else generation++;
      });
      stop = () => { clearInterval(timer); app.remove(); };
      poll();
    }
    return () => {
      listeners.delete(listener);
      if (!listeners.size) {
        generation++;
        inFlight = null;
        catchUp = false;
        summary = empty;
        if (stores.get(userId) === store) stores.delete(userId);
        stop?.();
        stop = undefined;
      }
    };
  };
  const store = { getSnapshot, subscribe, refresh };
  return store;
}
const stores = new Map<string, ReturnType<typeof createSummaryStore>>();
function summaryHandle(userId: string) {
  return {
    getSnapshot: () => stores.get(userId)?.getSnapshot() ?? empty,
    subscribe: (listener: () => void) => {
      let store = stores.get(userId);
      if (!store) { store = createSummaryStore(userId); stores.set(userId, store); }
      return store.subscribe(listener);
    },
    refresh: () => stores.get(userId)?.refresh() ?? Promise.resolve(),
  };
}
const subscribeEmpty = () => () => {};
const getEmpty = () => empty;
const refreshEmpty = () => Promise.resolve();

export function useUnreadSummary() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const store = useMemo(() => userId ? summaryHandle(userId) : null, [userId]);
  const summary = useSyncExternalStore(
    store?.subscribe ?? subscribeEmpty,
    store?.getSnapshot ?? getEmpty,
    getEmpty,
  );
  const refresh = store?.refresh ?? refreshEmpty;
  useFocusEffect(useCallback(() => {
    void refresh().catch(() => {});
  }, [refresh]));
  return { ...summary, refresh };
}
