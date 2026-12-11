import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import * as Crypto from "expo-crypto";
import { supabase } from "../services/supabase";
import type { GiftEvent } from "../components/GiftTray";
export type RoomNotice = {
  id: string;
  kind:
    | "joined"
    | "left"
    | "joined_mic"
    | "left_mic"
    | "seat_moved"
    | "admin_added"
    | "admin_removed"
    | "followed_host";
  user_id: string;
  display_name: string;
  created_at: string;
};
export type RoomIdentity = {
  user_id: string;
  vip: number;
  aristocracy: number;
  aristocracyName?: string;
  level?: number;
  badges?: string[];
};
export function useRoomSocial(
  roomId: string,
  userId: string,
  admitted: boolean,
) {
  const [notices, setNotices] = useState<RoomNotice[]>([]),
    [giftCoins, setGiftCoins] = useState<number | null>(null);
  const [total, setTotal] = useState<number | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [identities, setIdentities] = useState<Record<string, RoomIdentity>>({}),
    [giftEvents, setGiftEvents] = useState<GiftEvent[]>([]);
  const generation = useRef(0),
    seen = useRef(new Set<string>()),
    after = useRef<string | null>(null),
    inFlight = useRef(false),
    heartInFlight = useRef(false),
    pendingHeart = useRef<string | null>(null);
  const remember = useCallback((events: GiftEvent[]) => {
    const fresh = events.filter((e) => {
      if (seen.current.has(e.id)) return false;
      seen.current.add(e.id);
      return true;
    });
    while (seen.current.size > 300)
      seen.current.delete(seen.current.values().next().value!);
    if (fresh.length) setGiftEvents((v) => [...v, ...fresh].slice(0, 8));
  }, []);
  const reload = useCallback(async () => {
    if (
      !admitted ||
      !userId ||
      inFlight.current ||
      AppState.currentState === "background"
    )
      return;
    inFlight.current = true;
    const gen = generation.current;
    try {
      const { data, error: failure } = await supabase.rpc("room_social", {
        p_room: roomId,
        p_action: "snapshot",
        p_payload: after.current ? { after: after.current } : {},
      });
      if (gen !== generation.current) return;
      if (failure) throw failure;
      setTotal((v) => Math.max(v ?? 0, Number(data.total) || 0));
      setError("");
      setGiftCoins(Number(data.giftCoins) || 0);
      remember(data.events ?? []);
      after.current = data.serverTime;
      setIdentities(
        Object.fromEntries(
          (data.identities ?? []).map((i: RoomIdentity) => [i.user_id, i]),
        ),
      );
      setNotices(data.notices ?? []);
    } catch (e: any) {
      if (gen === generation.current)
        setError(
          e.code === "PGRST202"
            ? "Room reactions are awaiting an update."
            : e.message || "Could not refresh room reactions.",
        );
    } finally {
      if (gen === generation.current) inFlight.current = false;
    }
  }, [admitted, userId, roomId, remember]);
  useEffect(() => {
    generation.current++;
    after.current = null;
    seen.current.clear();
    inFlight.current = false;
    heartInFlight.current = false;
    pendingHeart.current = null;
    setBusy(false);
    setTotal(null);
    setNotices([]);
    setGiftCoins(null);
    setIdentities({});
    setGiftEvents([]);
    setError("");
    void reload();
    const timer = setInterval(() => void reload(), 2500);
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") void reload();
    });
    return () => {
      generation.current++;
      clearInterval(timer);
      app.remove();
    };
  }, [reload]);
  const sendHeart = useCallback(async () => {
    if (!admitted || !userId || heartInFlight.current) return false;
    heartInFlight.current = true;
    setBusy(true);
    const gen = generation.current;
    const key = pendingHeart.current ?? Crypto.randomUUID();
    pendingHeart.current = key;
    try {
      const { data, error: failure } = await supabase.rpc("room_social", {
        p_room: roomId,
        p_action: "heart",
        p_payload: { requestKey: key },
      });
      if (gen !== generation.current) return false;
      if (failure) throw failure;
      pendingHeart.current = null;
      setTotal((v) => Math.max(v ?? 0, Number(data.total) || 0));
      if (data.code === "daily_limit") {
        setError(
          "You’ve sent 500 hearts to this room today. Come back tomorrow.",
        );
        return false;
      }
      if (data.code === "slow_down") {
        setError("Give it a moment before sending another heart.");
        return false;
      }
      setError("");
      return data.code === "ok";
    } catch (e: any) {
      if (gen === generation.current)
        setError(
          e.code === "PGRST202"
            ? "Room reactions are awaiting an update."
            : e.message || "Heart not confirmed. Tap to retry.",
        );
      return false;
    } finally {
      if (gen === generation.current) {
        heartInFlight.current = false;
        setBusy(false);
      }
    }
  }, [admitted, userId, roomId]);
  return {
    total,
    notices,
    giftCoins,
    error,
    busy,
    identities,
    giftEvents,
    reload,
    sendHeart,
    rememberGift: (event: GiftEvent) => remember([event]),
    finishGift: () => setGiftEvents((v) => v.slice(1)),
  };
}
