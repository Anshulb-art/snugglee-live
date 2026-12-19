import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";

type Item = { type: string; sku: string; active: boolean };
type Row = { user_id: string; equipped: boolean; expires_at: string | null; cosmetics: Item | Item[] | null };
type Frame = { sku: string; until: number };
type Inventory = ReadonlyMap<string, number> & { readonly frames?: ReadonlyMap<string, Frame> };
const none: Inventory = new Map();

// A VIP title, staff role or matching display name never grants a bubble.
export function bubbleExpiry(rows: Row[], members: Set<string>, now: number): Inventory {
  const valid = new Map<string, number>();
  for (const row of rows) {
    const item = Array.isArray(row.cosmetics) ? row.cosmetics[0] : row.cosmetics;
    const until = row.expires_at === null ? Infinity : Date.parse(row.expires_at);
    if (members.has(row.user_id) && row.equipped === true && item?.active === true &&
      item.type === "chat_bubble" && item.sku === "bubble_royal_glass" && until > now) {
      valid.set(row.user_id, until);
    }
  }
  return valid;
}

// The same authorized response already contains the sender's equipped frame.
// Its lifetime is independent of the chat bubble. Never infer one from VIP,
// use an older room's results, or query private inventory on a missing RPC.
export function senderArt(rows: Row[], members: Set<string>, now: number): Inventory {
  const frames = new Map<string, Frame>();
  for (const row of rows) {
    const item = Array.isArray(row.cosmetics) ? row.cosmetics[0] : row.cosmetics;
    if (!members.has(row.user_id) || row.equipped !== true || item?.active !== true ||
        item.type !== "frame" || typeof item.sku !== "string" || !item.sku.trim()) continue;
    const until = row.expires_at === null ? Infinity : Date.parse(row.expires_at);
    if (until > now) frames.set(row.user_id, { sku: item.sku, until });
  }
  return Object.assign(bubbleExpiry(rows, members, now), { frames });
}

// Read only current chat participants, in bounded batches. Never delay sending.
export function useRoomBubbles(roomId: string, scope: string, senders: string[]) {
  const key = scope ? [...new Set(senders)].sort().join(",") : "";
  const [inventory, setInventory] = useState<{ scope: string; roomId: string; value: Inventory }>();
  useEffect(() => {
    if (!key) { setInventory(undefined); return; }
    let live = true;
    const users = key.split(",");
    const members = new Set(users);
    let expiry: ReturnType<typeof setTimeout>;
    let deadline: ReturnType<typeof setTimeout>;
    let request: AbortController | undefined;
    function publish(rows: Row[]) {
      if (!live) return;
      clearTimeout(expiry);
      const now = Date.now();
      const value = senderArt(rows, members, now);
      let first = Math.min(...value.values());
      value.frames?.forEach(frame => { first = Math.min(first, frame.until); });
      if (Number.isFinite(first)) expiry = setTimeout(() => publish(rows), Math.min(first - now, 2147483647));
      setInventory({ scope, roomId, value });
    }
    async function read() {
      if (!live || request) return;
      const abort = request = new AbortController();
      deadline = setTimeout(() => abort.abort(), 12000);
      try {
        const rows: Row[] = [];
        for (let i = 0; i < users.length; i += 40) {
          const { data, error } = await supabase.rpc("room_member_art", {
            p_room_id: roomId, p_members: users.slice(i, i + 40),
          }).abortSignal(abort.signal);
          if (!live) return;
          if (error || abort.signal.aborted) { publish([]); return; }
          rows.push(...(data ?? []));
        }
        publish(rows);
      } catch {
        publish([]);
      } finally {
        clearTimeout(deadline);
        request = undefined;
      }
    }
    void read();
    const poll = setInterval(read, 30000);
    return () => {
      live = false;
      clearInterval(poll);
      clearTimeout(expiry);
      clearTimeout(deadline);
      request?.abort();
    };
  }, [roomId, scope, key]);
  return key && inventory?.roomId === roomId && inventory.scope === scope ? inventory.value : none;
}
