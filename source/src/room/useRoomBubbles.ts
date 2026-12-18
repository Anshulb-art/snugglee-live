import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";

type Item = { type: string; sku: string; active: boolean };
type Row = { user_id: string; equipped: boolean; expires_at: string | null; cosmetics: Item | Item[] | null };
type Inventory = ReadonlyMap<string, number>;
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

// Read only current chat participants, in bounded batches. Never delay sending.
export function useRoomBubbles(roomId: string, scope: string, senders: string[]) {
  const key = scope ? [...new Set(senders)].sort().join(",") : "";
  const [inventory, setInventory] = useState<{ scope: string; value: Inventory }>();
  useEffect(() => {
    if (!key) { setInventory(undefined); return; }
    let live = true;
    const users = key.split(",");
    let expiry: ReturnType<typeof setTimeout>;
    let deadline: ReturnType<typeof setTimeout>;
    let request: AbortController | undefined;
    function publish(entries: Inventory) {
      if (!live) return;
      clearTimeout(expiry);
      const now = Date.now();
      const value = new Map([...entries].filter(([, until]) => until > now));
      const first = Math.min(...value.values());
      if (Number.isFinite(first)) expiry = setTimeout(() => publish(value), Math.min(first - now, 2147483647));
      setInventory({ scope, value });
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
          if (error || abort.signal.aborted) { publish(none); return; }
          rows.push(...(data ?? []));
        }
        publish(bubbleExpiry(rows, new Set(users), Date.now()));
      } catch {
        publish(none);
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
  return key && inventory?.scope === scope ? inventory.value : none;
}
