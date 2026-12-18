import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { supabase } from "../services/supabase";
import { checkedRpc } from "../room/api";

export type AccessState = {
  status: "checking" | "unavailable" | "active" | "suspended" | "restricted";
  reason?: string;
  startsAt?: string;
  expiresAt?: string;
};

function validDate(value: unknown) {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : undefined;
}

// Only the authenticated member can read the reason. Never infer it from presence.
export function accountNotice(data: any): AccessState {
  if (typeof data?.status !== "string" || !data.status.trim()) return { status: "unavailable" };
  if (data.status === "active") return { status: "active" };
  return {
    status: data.status === "suspended" ? "suspended" : "restricted",
    reason: typeof data.reason === "string" ? data.reason.trim() || undefined : undefined,
    startsAt: validDate(data.startsAt),
    expiresAt: validDate(data.expiresAt),
  };
}

export function useAccountStatus(userId?: string) {
  const [last, setLast] = useState<{ id: string; state: AccessState }>();
  const loadRef = useRef<() => void>(() => {});
  const retry = useCallback(() => loadRef.current(), []);
  useEffect(() => {
    setLast(undefined);
    if (!userId) return;
    let live = true, busy = false, repeat = false;
    const load = async () => {
      if (!live) return;
      if (busy) { repeat = true; return; }
      busy = true;
      let next: AccessState;
      try {
        next = accountNotice(await checkedRpc("live_account_state", {}));
      } catch {
        next = { status: "unavailable" };
      }
      busy = false;
      if (!live) return;
      if (repeat) { repeat = false; void load(); return; }
      // A transport failure cannot lift a suspension or close an active call.
      setLast(previous => next.status === "unavailable" && previous?.id === userId
        ? previous : { id: userId, state: next });
    };
    loadRef.current = () => { void load(); };
    void load();
    const channel = supabase.channel("account-state:" + userId).on("postgres_changes", {
      event: "*", schema: "public", table: "live_account_versions", filter: "user_id=eq." + userId,
    }, () => void load()).subscribe();
    const timer = setInterval(() => { if (!busy && AppState.currentState === "active") void load(); }, 15000);
    const sub = AppState.addEventListener("change", s => { if (s === "active") void load(); });
    return () => {
      live = false;
      loadRef.current = () => {};
      clearInterval(timer);
      sub.remove();
      void supabase.removeChannel(channel);
    };
  }, [userId]);
  const current: AccessState = !userId ? { status: "active" }
    : last?.id === userId ? last.state : { status: "checking" };
  return { ...current, retry };
}
