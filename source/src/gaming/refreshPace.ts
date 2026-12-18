// How long the game screen waits before asking the server for the table again.
// Waiting for someone else's move is when a delay is felt, so that case refreshes fastest.
import type { Table } from "./catalog";

export const REFRESH_WAITING = 1500, REFRESH_ON_TURN = 3000, REFRESH_IDLE = 2500;

export function refreshDelay(table: Pick<Table, "status" | "players" | "state"> | null | undefined, uid: string): number {
  if (!table || table.status !== "running") return REFRESH_IDLE;
  const seat = table.players.findIndex((p) => p.id === uid);
  if (seat < 0) return REFRESH_IDLE;
  return table.state.turn === seat ? REFRESH_ON_TURN : REFRESH_WAITING;
}
