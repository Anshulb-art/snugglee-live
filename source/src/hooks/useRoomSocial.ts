import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
const PLAYBACK_WINDOW = 8_000;
const COMBO_WINDOW = 3_500;
type PendingGift = GiftEvent & { receivedAt: number };
// Keep the receipt stream separate from the animation queue. One animation
// may represent several receipts, and a delayed event may skip playback.
export type RoomGiftReceipt = Pick<GiftEvent, "id" | "senderId" | "recipientId" |
  "giftName" | "quantity" | "created_at" | "system">;

export function mergeRoomReceipts(previous: RoomGiftReceipt[], events: GiftEvent[]) {
  const rows = new Map(previous.map(row => [row.id, row]));
  for (const event of events) {
    if (!event.id || !event.giftName || !Number.isSafeInteger(event.quantity) || event.quantity < 1) continue;
    const old = rows.get(event.id);
    // The local send confirmation carries IDs. The server snapshot carries
    // the actual issue time. Join only on a matching receipt, never names.
    if (old && (old.quantity !== event.quantity || old.giftName !== event.giftName ||
        (old.senderId && event.senderId && old.senderId !== event.senderId) ||
        (old.recipientId && event.recipientId && old.recipientId !== event.recipientId))) continue;
    const created_at = event.created_at || old?.created_at;
    if (created_at && !Number.isFinite(Date.parse(created_at))) continue;
    rows.set(event.id, {
      id: event.id, quantity: event.quantity, giftName: event.giftName, created_at,
      senderId: event.senderId ?? old?.senderId, recipientId: event.recipientId ?? old?.recipientId,
      system: event.system ?? old?.system,
    });
  }
  return [...rows.values()].slice(-40);
}

// Combine only verified participants and SKUs. Different members may share
// display names, and a coin rose can look identical to a crystal rose.
export function queueRoomGifts(
  current: PendingGift[], incoming: PendingGift[], now: number,
): PendingGift[] {
  const queue = current.filter(event => now - event.receivedAt < PLAYBACK_WINDOW);
  for (const gift of incoming) {
    if (now - gift.receivedAt >= PLAYBACK_WINDOW) continue;
    const tail = queue[queue.length - 1];
    if (tail && gift.artwork === "rose" && tail.artwork === "rose"
      && gift.giftId && gift.giftId === tail.giftId
      && gift.senderId && gift.senderId === tail.senderId
      && gift.recipientId && gift.recipientId === tail.recipientId
      && !!gift.system === !!tail.system
      && Math.abs(gift.receivedAt - tail.receivedAt) <= COMBO_WINDOW
      && Number.isSafeInteger(gift.quantity + tail.quantity)) {
      queue[queue.length - 1] = { ...gift, quantity: tail.quantity + gift.quantity };
    } else {
      queue.push(gift);
    }
  }
  // Preserve the currently playing gift. Keep a short backlog in busy rooms.
  return queue.length <= 4 ? queue : [queue[0], ...queue.slice(-3)];
}

// Older snapshots provide only names. Use one read for the batch, constrained
// by room and receipt IDs. Unavailable or private receipts play separately.
async function identifyRoses(roomId: string, gifts: PendingGift[]) {
  const ids = gifts.filter(gift => gift.artwork === "rose" && !gift.giftId).map(gift => gift.id);
  if (!ids.length) return gifts;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 950);
  try {
    const { data } = await supabase.from("gift_receipts")
      .select("id,sender_id,recipient_id,gift_id")
      .eq("room_id", roomId).in("id", ids).abortSignal(controller.signal);
    if (!data) return gifts;
    return gifts.map(gift => {
      const row = data.find(receipt => receipt.id === gift.id);
      return row ? { ...gift, senderId: row.sender_id, recipientId: row.recipient_id, giftId: row.gift_id } : gift;
    });
  } catch {
    return gifts;
  } finally {
    clearTimeout(timeout);
  }
}

export function useRoomSocial(
  roomId: string,
  userId: string,
  admitted: boolean,
  showGifts = true,
  visitId?: string,
) {
  const [notices, setNotices] = useState<RoomNotice[]>([]),
    [giftCoins, setGiftCoins] = useState<number | null>(null);
  const [total, setTotal] = useState<number | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [identities, setIdentities] = useState<Record<string, RoomIdentity>>({}),
    [giftEvents, setGiftEvents] = useState<PendingGift[]>([]);
  const generation = useRef(0),
    serverOffset = useRef<number | null>(null),
    seen = useRef(new Set<string>()),
    after = useRef<string | null>(null),
    inFlight = useRef(false),
    heartInFlight = useRef(false),
    pendingHeart = useRef<string | null>(null);
  // Keep the social subscription running in Quiet view. Only the ephemeral
  // presentation belongs to the current visible room and authenticated visit.
  const receiptScope = useMemo(() => admitted && visitId && userId ? { visitId } : null,
    [roomId, userId, admitted, visitId]);
  const [history, setHistory] = useState<{ scope: {visitId: string}; rows: RoomGiftReceipt[] }>();
  const recordReceipts = useCallback((events: GiftEvent[]) => {
    if (receiptScope && events.length) {
      setHistory(old => ({
        scope: receiptScope,
        rows: mergeRoomReceipts(old?.scope === receiptScope ? old.rows : [], events),
      }));
    }
  }, [receiptScope]);
  const visit = useMemo(() => ({ visible: showGifts && admitted, epoch: 0 }), [roomId, userId, admitted, showGifts, visitId]);
  const activeVisit = useRef(visit);
  useEffect(() => {
    activeVisit.current = visit;
    after.current = null;
    setGiftEvents([]);
    return () => { visit.epoch++; };
  }, [visit]);

  const remember = useCallback((events: GiftEvent[], serverTime?: string) => {
    const session = activeVisit.current;
    const epoch = session.epoch;
    const received = Date.now();
    const stamp = serverTime ? Date.parse(serverTime) : received;
    const fresh: PendingGift[] = [];
    for (const event of events) {
      if (!event.id || seen.current.has(event.id) || !Number.isSafeInteger(event.quantity) || event.quantity <= 0) continue;
      seen.current.add(event.id);
      // Compare server timestamps with each other, never with the phone's clock.
      const age = event.created_at && serverTime ? Math.max(0, stamp - Date.parse(event.created_at)) : 0;
      if (age < PLAYBACK_WINDOW) fresh.push({ ...event, receivedAt: received - age });
    }
    while (seen.current.size > 300)
      seen.current.delete(seen.current.values().next().value!);
    if (!fresh.length || !session.visible || AppState.currentState === "background") return;
    const enqueue = (gifts: PendingGift[]) => {
      if (session !== activeVisit.current || epoch !== session.epoch) return;
      const now = Date.now();
      recordReceipts(gifts.filter(gift => gift.senderId && gift.recipientId));
      setGiftEvents(previous => queueRoomGifts(previous, gifts, now));
    };
    if (serverTime && fresh.some(g => g.artwork === "rose" && !g.giftId)) {
      void identifyRoses(roomId, fresh).then(enqueue);
    } else {
      enqueue(fresh);
    }
  }, [roomId, recordReceipts]);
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
    const session = activeVisit.current, epoch = session.epoch;
    try {
      const { data, error: failure } = await supabase.rpc("room_social", {
        p_room: roomId,
        p_action: "snapshot",
        p_payload: after.current ? { after: after.current } : {},
      });
      if (gen !== generation.current) return;
      if (failure) throw failure;
      const serverNow = Date.parse(data.serverTime);
      if (Number.isFinite(serverNow)) serverOffset.current = serverNow - Date.now();
      setTotal((v) => Math.max(v ?? 0, Number(data.total) || 0));
      setError("");
      setGiftCoins(Number(data.giftCoins) || 0);
      if (session === activeVisit.current && session.epoch === epoch) {
        recordReceipts(data.events ?? []);
        remember(data.events ?? [], data.serverTime);
        after.current = data.serverTime;
      }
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
  }, [admitted, userId, roomId, remember, recordReceipts]);
  useEffect(() => {
    generation.current++;
    serverOffset.current = null;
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
    setHistory(undefined);
    setError("");
    void reload();
    const timer = setInterval(() => void reload(), 2500);
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void reload();
      } else {
        activeVisit.current.epoch++;
        after.current = null;
        setGiftEvents([]);
      }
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
    serverOffset,
    notices,
    giftCoins,
    error,
    busy,
    identities,
    giftReceipts: receiptScope && history?.scope === receiptScope ? history.rows : [],
    giftEvents: visit === activeVisit.current && showGifts ? giftEvents : [],
    reload,
    sendHeart,
    rememberGift: (event: GiftEvent) => {
      if (visit !== activeVisit.current) return;
      if (event.senderId === userId && event.recipientId) recordReceipts([event]);
      if (visit.visible) remember([event]);
    },
    finishGift: () => {
      const now = Date.now();
      setGiftEvents(v => v[0]?.id === giftEvents[0]?.id ? queueRoomGifts(v.slice(1), [], now) : v);
    },
  };
}
