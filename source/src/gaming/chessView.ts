// What the chess screen shows besides the pieces. Pure functions, so the
// captured-piece trays, last-move marks and wording can be tested without a device.

type Side = "w" | "b";
const START: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const ORDER = ["q", "r", "b", "n", "p"];
const SQUARE = /^[a-h][1-8]$/;

/**
 * Pieces each side has lost and who is ahead, read from the board alone so it
 * needs nothing extra from the server. `lead` is in pawns: positive for White.
 */
export function chessMaterial(board: (string | null)[] | undefined) {
  const count: Record<Side, Record<string, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
  };
  if (!board || board.length !== 64) return { lost: { w: [] as string[], b: [] as string[] }, lead: 0 };
  for (const piece of board) {
    if (!piece) continue;
    const side = piece[0] as Side, type = piece[1];
    if (count[side] && type in START) count[side][type]++;
  }
  const lost = (side: Side) => {
    const c = count[side];
    // A promoted pawn appears as an extra piece. It left the board by promoting, not by capture.
    const promoted = ORDER.reduce((n, type) => (type === "p" ? n : n + Math.max(0, c[type] - START[type])), 0);
    return ORDER.flatMap((type) =>
      Array<string>(Math.max(0, START[type] - c[type] - (type === "p" ? promoted : 0))).fill(type));
  };
  const points = (side: Side) => ORDER.reduce((n, type) => n + VALUE[type] * count[side][type], 0);
  return { lost: { w: lost("w"), b: lost("b") }, lead: points("w") - points("b") };
}

/**
 * The squares of the move just played. The server sends both. A server that
 * predates `lastMove` still gets the destination marked, read from the notation.
 */
export function chessLastMove(state: { lastMove?: { from?: string; to?: string } | null; moves?: string[] }): { from?: string; to?: string } {
  const sent = state.lastMove;
  if (sent && SQUARE.test(sent.from || "") && SQUARE.test(sent.to || "")) return { from: sent.from, to: sent.to };
  const moves = state.moves || [], san = moves[moves.length - 1];
  if (typeof san !== "string") return {};
  const rank = moves.length % 2 ? "1" : "8";
  if (san.startsWith("O-O-O")) return { from: "e" + rank, to: "c" + rank };
  if (san.startsWith("O-O")) return { from: "e" + rank, to: "g" + rank };
  const to = san.replace(/[+#?!]+$/, "").replace(/=[QRBN]$/, "").slice(-2);
  return SQUARE.test(to) ? { to } : {};
}

/** The latest moves as numbered pairs, oldest first: `{ number: 5, white: "O-O", black: "Bg4" }`. */
export function chessMoveRows(moves: string[] | undefined, rows = 4) {
  const all: { number: number; white: string; black?: string; last: "white" | "black" | null }[] = [];
  const list = moves || [];
  for (let i = 0; i < list.length; i += 2)
    all.push({
      number: i / 2 + 1,
      white: list[i],
      black: list[i + 1],
      last: i + 2 >= list.length ? (list[i + 1] === undefined ? "white" : "black") : null,
    });
  return all.slice(-rows);
}

/** One line under the board that always says whose move it is and what to do next. */
export function chessStatus(view: {
  running: boolean;
  busy: boolean;
  myTurn: boolean;
  turn: number;
  check: boolean;
  selected: string | null;
  result?: string | null;
  winners?: number[];
}) {
  const side = (seat: number) => (seat === 0 ? "White" : "Black");
  if (!view.running) {
    if (!view.result) return "Final position";
    return view.result === "Checkmate" && view.winners?.length === 1
      ? `Checkmate · ${side(view.winners[0])} wins`
      : view.result;
  }
  if (view.busy) return "Updating the board…";
  if (!view.myTurn) return `${side(view.turn)} ${view.check ? "is in check" : "to move"}`;
  if (view.selected) return `${view.selected} selected · tap a marked square`;
  return view.check ? "Check! Move your king, block or capture" : "Your move · tap a piece";
}
