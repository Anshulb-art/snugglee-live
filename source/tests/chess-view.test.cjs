const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), ts = require("typescript");

const view = (() => {
  const m = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, "../src/gaming/chessView.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function("module", "exports", code)(m, m.exports);
  return m.exports;
})();
// A board from the first field of a FEN string, in the order the server sends it (a8 … h1).
const board = (fen) => fen.split("/").flatMap((row) => [...row].flatMap((ch) => (/\d/.test(ch) ? Array(Number(ch)).fill(null) : [(ch === ch.toUpperCase() ? "w" : "b") + ch.toLowerCase()])));
const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR";

test("Chess material: nothing is captured at the start and captures are listed most valuable first", () => {
  assert.equal(board(START).length, 64);
  assert.deepEqual(view.chessMaterial(board(START)), { lost: { w: [], b: [] }, lead: 0 });
  // White has lost a rook and two pawns; Black a queen, a bishop and a knight.
  const m = view.chessMaterial(board("rn2kb1r/pppppppp/8/8/8/8/PPPPPP2/RNBQKBN1"));
  assert.deepEqual(m.lost, { w: ["r", "p", "p"], b: ["q", "b", "n"] });
  assert.equal(m.lead, (39 - 7) - (39 - 15));
});

test("Chess material: a promoted pawn is extra material, not a captured pawn", () => {
  // White promoted the a-pawn to a second queen. Black never captured anything.
  const promoted = view.chessMaterial(board("1nbqkbnr/1ppppppp/8/8/8/8/1PPPPPPP/QNBQKBNR"));
  assert.deepEqual(promoted.lost.w, ["r"], "the rook on a1 is gone; the pawn was not captured");
  assert.deepEqual(promoted.lost.b, ["r", "p"]);
  assert.equal(promoted.lead, (39 - 1 - 5 + 9) - (39 - 5 - 1));
  // Under-promotions to a third knight and a third rook, plus one pawn really captured.
  const under = view.chessMaterial(board("4k3/8/8/8/8/8/PPPPP3/RNBQKBNR".replace("4k3", "4k1NR")));
  assert.deepEqual(under.lost.w, ["p"]);
});

test("Chess material: an unknown or incomplete board shows nothing instead of thirty captures", () => {
  for (const value of [undefined, [], Array(63).fill(null)]) assert.deepEqual(view.chessMaterial(value), { lost: { w: [], b: [] }, lead: 0 });
  assert.deepEqual(view.chessMaterial(board(START).map((p) => (p === "wq" ? "w?" : p))).lost.w, ["q"]);
});

test("Chess last move: uses the server's squares, else reads the destination from the notation", () => {
  assert.deepEqual(view.chessLastMove({ lastMove: { from: "g1", to: "f3" }, moves: ["Nf3"] }), { from: "g1", to: "f3" });
  assert.deepEqual(view.chessLastMove({ moves: [] }), {});
  assert.deepEqual(view.chessLastMove({}), {});
  const fallback = (...moves) => view.chessLastMove({ moves });
  assert.deepEqual(fallback("e4"), { to: "e4" });
  assert.deepEqual(fallback("e4", "Nf6"), { to: "f6" });
  assert.deepEqual(fallback("exd5"), { to: "d5" });
  assert.deepEqual(fallback("Rad1+"), { to: "d1" });
  assert.deepEqual(fallback("e4", "Qh4#"), { to: "h4" });
  assert.deepEqual(fallback("bxa8=N+"), { to: "a8" });
  assert.deepEqual(fallback("e8=Q"), { to: "e8" });
  // Castling moves the king two squares on the mover's own back rank.
  assert.deepEqual(fallback("O-O"), { from: "e1", to: "g1" });
  assert.deepEqual(fallback("e4", "O-O"), { from: "e8", to: "g8" });
  assert.deepEqual(fallback("O-O-O+"), { from: "e1", to: "c1" });
  assert.deepEqual(fallback("e4", "O-O-O"), { from: "e8", to: "c8" });
  // Anything unexpected marks nothing rather than a wrong square.
  for (const odd of ["", "??", "resigns", 7, null]) assert.deepEqual(view.chessLastMove({ moves: [odd] }), {});
  for (const lastMove of [null, {}, { from: "e2" }, { from: "e2", to: "e9" }, { from: 5, to: "e4" }]) assert.deepEqual(view.chessLastMove({ lastMove, moves: ["e4"] }), { to: "e4" });
});

test("Chess move list: numbered pairs, the latest four, with the newest move flagged", () => {
  assert.deepEqual(view.chessMoveRows([]), []);
  assert.deepEqual(view.chessMoveRows(undefined), []);
  assert.deepEqual(view.chessMoveRows(["e4"]), [{ number: 1, white: "e4", black: undefined, last: "white" }]);
  assert.deepEqual(view.chessMoveRows(["e4", "e5"]), [{ number: 1, white: "e4", black: "e5", last: "black" }]);
  const rows = view.chessMoveRows(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Bxc6", "dxc6", "O-O", "Bg4", "h3"]);
  assert.deepEqual(rows.map((r) => r.number), [3, 4, 5, 6]);
  assert.deepEqual(rows.map((r) => r.last), [null, null, null, "white"]);
  assert.deepEqual(rows.at(-1), { number: 6, white: "h3", black: undefined, last: "white" });
  assert.equal(view.chessMoveRows(Array(40).fill("Nf3"), 2).length, 2);
});

test("Chess status: one line for every situation at the table", () => {
  const base = { running: true, busy: false, myTurn: true, turn: 0, check: false, selected: null };
  assert.equal(view.chessStatus(base), "Your move · tap a piece");
  assert.equal(view.chessStatus({ ...base, selected: "g1" }), "g1 selected · tap a marked square");
  assert.equal(view.chessStatus({ ...base, check: true }), "Check! Move your king, block or capture");
  assert.equal(view.chessStatus({ ...base, check: true, selected: "e1" }), "e1 selected · tap a marked square");
  assert.equal(view.chessStatus({ ...base, myTurn: false }), "White to move");
  assert.equal(view.chessStatus({ ...base, myTurn: false, turn: 1, check: true }), "Black is in check");
  assert.equal(view.chessStatus({ ...base, busy: true, myTurn: false }), "Updating the board…");
  const over = { ...base, running: false, myTurn: false };
  assert.equal(view.chessStatus({ ...over, result: "Checkmate", winners: [1] }), "Checkmate · Black wins");
  assert.equal(view.chessStatus({ ...over, result: "Checkmate", winners: [0] }), "Checkmate · White wins");
  assert.equal(view.chessStatus({ ...over, result: "Draw — stalemate", winners: [] }), "Draw — stalemate");
  assert.equal(view.chessStatus({ ...over, result: "Alice resigned", winners: [1] }), "Alice resigned");
  assert.equal(view.chessStatus({ ...over, result: null }), "Final position");
});
