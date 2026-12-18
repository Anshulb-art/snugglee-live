// What the grid games show besides the pieces: the move just played and, once a
// game is over, the line that won it. Pure functions, tested without a device.

/**
 * The cell (or, in Dots, the edge) played last and what it changed: the discs
 * it flipped in Reversi, the boxes it closed in Dots. Null until the server
 * sends it, so the screen also works with a server that predates `last`.
 */
export function classicLast(state: { last?: { cell?: number; also?: number[] } | null; board?: number[] }): { cell: number; also: number[] } | null {
  const last = state.last;
  if (!last || typeof last.cell !== "number" || !Number.isInteger(last.cell) || last.cell < 0) return null;
  return { cell: last.cell, also: Array.isArray(last.also) ? last.also.filter((n) => Number.isInteger(n) && n >= 0) : [] };
}

/** Every cell that belongs to a completed line of `needed` equal pieces, in board order. */
export function winningCells(board: number[] | undefined, rows: number, cols: number, needed: number): number[] {
  const found = new Set<number>();
  if (!board || board.length !== rows * cols) return [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const player = board[r * cols + c];
      if (!(player >= 0)) continue;
      for (const [dr, dc] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
        const endR = r + (needed - 1) * dr, endC = c + (needed - 1) * dc;
        if (endR < 0 || endR >= rows || endC < 0 || endC >= cols) continue;
        const line = Array.from({ length: needed }, (_, i) => (r + i * dr) * cols + c + i * dc);
        if (line.every((cell) => board[cell] === player)) line.forEach((cell) => found.add(cell));
      }
    }
  return [...found].sort((a, b) => a - b);
}
