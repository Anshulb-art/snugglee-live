// Sizes that keep a match on one screen, from small phones to tablets and foldables.
// Pure arithmetic: no device calls, so it behaves the same on every phone and in tests.
import { createContext } from "react";
import type { GameKey } from "./catalog";

/** The room the game screen gives a match: window width, and the height between the safe areas. */
export type BoardRoom = { width: number; height: number };
/** Set by the game screen. Boards rendered anywhere else get null and keep their plain layout. */
export const BoardRoomContext = createContext<BoardRoom | null>(null);

/** Height of the bars above a running match: screen header, voice row and the top padding. */
export const HUB_BARS = 126;
const COLUMN_MAX = 720, COLUMN_PADDING = 28;

/** Width of the column the game screen lays a match out in. */
export const columnWidth = (windowWidth: number) => Math.min(windowWidth, COLUMN_MAX + COLUMN_PADDING) - COLUMN_PADDING;

// Boards that grow with the screen width: [points of height per point of width, height of everything else].
// Measured with the layout probe; a stale number only changes how large a board is drawn on a wide screen.
const SHAPE: Partial<Record<GameKey, readonly [number, number]>> = {
  checkers: [1, 144], chess: [1, 244], connect4: [0.86, 122], dots: [1, 113], draw: [0.94, 654], fruit: [1, 277],
  jackaroo: [1, 429], ludo: [1, 375], memory: [1.5, 204], mines: [1, 221], reversi: [1, 113], seabattle: [1, 507],
  snakes: [1, 252], tictactoe: [1, 113],
};
const WIDE = 520, MIN_COLUMN = 380;

/**
 * On tablets, foldables and sideways screens a full-width board is taller than the screen.
 * Returns the widest column that still fits, or undefined when no limit is needed (every phone held upright).
 */
export function boardMaxWidth(game: GameKey, windowWidth: number, availableHeight: number): number | undefined {
  if (!(windowWidth >= WIDE) || !(availableHeight > 0)) return undefined;
  const shape = SHAPE[game];
  if (!shape) return undefined;
  const fit = Math.floor((availableHeight - HUB_BARS - 24 - shape[1]) / shape[0]);
  return Math.max(MIN_COLUMN, Math.min(COLUMN_MAX, fit));
}

export const POOL_RATIO = 1000 / 1800;
const POOL_BELOW = 192;      // hint (two lines), shot controls and the gaps between them
const POOL_CARDS = 135;      // player cards and turn line when they sit above the table
const POOL_MIN = 200, POOL_MIN_NARROW = 190, SIDE_MIN = 88, SIDE_MAX = 190, SIDE_GAP = 10;
export type PoolLayout = { tableWidth: number; side: boolean; sideWidth: number };

/**
 * Pool table size that leaves the shot controls on screen. The table is tall and narrow, so the
 * player cards move beside it whenever there is room; only very narrow screens keep them above.
 */
export function poolLayout(room: BoardRoom | null): PoolLayout | null {
  if (!room || !(room.width > 0) || !(room.height > 0)) return null;
  const column = columnWidth(room.width), space = room.height - HUB_BARS - POOL_BELOW;
  const smallest = column < 320 ? POOL_MIN_NARROW : POOL_MIN;
  if (column - smallest - SIDE_GAP >= SIDE_MIN) {
    const tableWidth = Math.round(Math.max(smallest, Math.min(space * POOL_RATIO, column - SIDE_MIN - SIDE_GAP)));
    return { tableWidth, side: true, sideWidth: Math.min(SIDE_MAX, column - tableWidth - SIDE_GAP) };
  }
  const tableWidth = Math.round(Math.max(Math.min(smallest, column), Math.min((space - POOL_CARDS) * POOL_RATIO, column)));
  return { tableWidth, side: false, sideWidth: 0 };
}

const CARROM_AROUND = 245;   // player cards, turn line, status lines and the shoot button
const CARROM_MIN = 240;

/** Carrom board width that keeps the board and the shoot button on one screen; undefined means full width. */
export function carromBoardWidth(room: BoardRoom | null): number | undefined {
  if (!room || !(room.width > 0) || !(room.height > 0)) return undefined;
  const column = columnWidth(room.width);
  const fit = Math.floor(room.height - HUB_BARS - CARROM_AROUND);
  return fit >= column ? undefined : Math.max(Math.min(CARROM_MIN, column), fit);
}
