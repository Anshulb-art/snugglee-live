const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), ts = require("typescript");
const React = require("react"), { renderToStaticMarkup } = require("react-dom/server");
const { Chess } = require("chess.js");
const { initialState, publicState, applyMove } = require("./game-engine-loader.cjs");

// Draws the chess table once and records every tappable control with its
// handlers. The component keeps no state, so a tap is: call the handler, then
// draw again with what it asked for.
function runtime() {
  const seen = { buttons: [], bars: [] }, cache = new Map();
  const host = (tag) => ({ children }) => React.createElement(tag, null, children);
  const rn = {
    View: (props) => { if (props.accessible) seen.bars.push(props.accessibilityLabel); return React.createElement("div", null, props.children); },
    Text: host("span"),
    Pressable: (props) => { seen.buttons.push(props); return React.createElement("div", null, props.children); },
    StyleSheet: { create: (v) => v },
  };
  const svg = { __esModule: true, default: host("svg") };
  for (const name of ["Circle", "ClipPath", "Defs", "Ellipse", "G", "Image", "Line", "LinearGradient", "Path", "RadialGradient", "Rect", "Stop", "Text"]) svg[name] = () => null;
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const m = { exports: {} };
    cache.set(file, m);
    const req = (id) => {
      if (id === "react-native") return rn;
      if (id === "react-native-svg") return svg;
      if (/\.(jpg|png)$/.test(id)) return id;
      if (id.startsWith(".")) {
        const base = path.resolve(path.dirname(file), id);
        for (const ext of [".ts", ".tsx"]) if (fs.existsSync(base + ext)) return load(base + ext);
      }
      return require(id);
    };
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
    new Function("module", "exports", "require", code)(m, m.exports, req);
    return m.exports;
  }
  const { ChessBoard } = load(path.resolve(__dirname, "../src/gaming/ChessBoard.tsx"));
  return (props) => {
    seen.buttons = []; seen.bars = [];
    const calls = { moves: [], selected: [], promotions: [] };
    const html = renderToStaticMarkup(React.createElement(ChessBoard, {
      busy: false, selected: null, promotion: "q",
      onMove: (m) => calls.moves.push(m), onSelect: (v) => calls.selected.push(v), onPromotion: (p) => calls.promotions.push(p),
      ...props,
    }));
    const squares = seen.buttons.filter((b) => /^[a-h][1-8] /.test(b.accessibilityLabel));
    return {
      calls, squares, bars: seen.bars,
      text: html.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim(),
      choices: seen.buttons.filter((b) => b.accessibilityLabel.startsWith("Promote to ")),
      square: (name) => squares.find((b) => b.accessibilityLabel.startsWith(name + " ")),
      press(label) { const b = seen.buttons.find((x) => x.accessibilityLabel.startsWith(label)); b.onPress(); return b; },
    };
  };
}
const players = [{ id: "a", name: "Alice" }, { id: "b", name: "Bob" }];
function play(moves, status = "running") {
  let state = initialState("chess");
  for (const m of moves) state = applyMove("chess", state, state.turn, { from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  const running = !state.result && status === "running";
  // What the server sends to seat 0, seat 1 and a spectator (-1).
  const view = (seat) => ({
    table: { id: "t", version: 1 + moves.length, game_key: "chess", status: running ? "running" : "finished", players, state: JSON.parse(JSON.stringify(publicState("chess", state, seat, running))) },
    seat,
    play: running && seat === state.turn,
  });
  return { state, view };
}

test("Chess: the server reports the squares of the move just played to everyone at the table", () => {
  assert.equal(publicState("chess", initialState("chess"), 0, true).lastMove, undefined);
  const { state, view } = play(["e2e4"]);
  for (const seat of [0, 1, -1]) assert.deepEqual(view(seat).table.state.lastMove, { from: "e2", to: "e4" });
  assert.deepEqual(JSON.parse(JSON.stringify(state)).lastMove, { from: "e2", to: "e4" }, "saved with the match");
  // Castling is reported as the king's move; en passant and promotion as the pawn's.
  assert.deepEqual(play(["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "e1g1"]).state.lastMove, { from: "e1", to: "g1" });
  assert.deepEqual(play(["e2e4", "a7a6", "e4e5", "d7d5", "e5d6"]).state.lastMove, { from: "e5", to: "d6" });
  const promoted = play(["a2a4", "b7b5", "a4b5", "a7a6", "b5a6", "c8b7", "a6b7", "b8c6", "b7a8n"]);
  assert.deepEqual(promoted.state.lastMove, { from: "b7", to: "a8" });
  assert.equal(promoted.state.moves.at(-1), "bxa8=N");
});

test("Chess: an illegal move is refused in plain words and changes nothing", () => {
  const { state } = play(["e2e4"]);
  const before = JSON.stringify(state);
  for (const move of [{ from: "e7", to: "e4" }, { from: "e2", to: "e3" }, { from: "z9", to: "e5" }, { from: "e7", to: "e5", promotion: "k" }, { to: "e5" }])
    assert.throws(() => applyMove("chess", state, 1, move), (error) => !/Invalid move|\{/.test(error.message) && /legal/.test(error.message), JSON.stringify(move));
  assert.equal(JSON.stringify(state), before);
});

test("Chess board: 64 squares, White's side by default, Black's for Black, nothing tappable for a spectator or while busy", () => {
  const draw = runtime(), { view } = play([]);
  const white = draw(view(0));
  assert.equal(white.squares.length, 64);
  assert.ok(white.squares[0].accessibilityLabel.startsWith("a8 br"));
  assert.ok(white.squares[63].accessibilityLabel.startsWith("h1 wr"));
  // Exactly the pieces with a legal move can be picked up: eight pawns and two knights.
  assert.deepEqual(white.squares.filter((b) => !b.disabled).map((b) => b.accessibilityLabel.slice(0, 2)).sort(), ["a2", "b1", "b2", "c2", "d2", "e2", "f2", "g1", "g2", "h2"]);
  assert.ok(white.squares.every((b) => !b.accessibilityLabel.includes("last move")));
  assert.equal(white.choices.length, 0);
  assert.match(white.text, /Your move · tap a piece/);
  assert.deepEqual(white.bars, ["Black, Bob. Captured 0 pieces", "White, You. Captured 0 pieces"]);

  const black = draw(view(1));
  assert.ok(black.squares[0].accessibilityLabel.startsWith("h1 wr"));
  assert.ok(black.squares.every((b) => b.disabled), "not Black's turn");
  assert.match(black.text, /White to move/);
  assert.deepEqual(black.bars, ["White, Alice. Captured 0 pieces", "Black, You. Captured 0 pieces"]);

  const watching = draw(view(-1));
  assert.ok(watching.squares[0].accessibilityLabel.startsWith("a8 "));
  assert.ok(watching.squares.every((b) => b.disabled));
  assert.deepEqual(watching.bars, ["Black, Bob. Captured 0 pieces", "White, Alice. Captured 0 pieces"]);

  const busy = draw({ ...view(0), play: false, busy: true });
  assert.ok(busy.squares.every((b) => b.disabled));
  for (const b of busy.squares) b.onPress();
  assert.deepEqual(busy.calls, { moves: [], selected: [], promotions: [] });
  assert.match(busy.text, /Updating the board/);
});

test("Chess board: pick a piece, see its moves, and send exactly the move the server offered", () => {
  const draw = runtime(), { view, state } = play([]);
  let board = draw(view(0));
  board.press("e2 ");
  assert.deepEqual(board.calls.selected, ["e2"]);

  board = draw({ ...view(0), selected: "e2" });
  assert.equal(board.square("e2").accessibilityState.selected, true);
  assert.deepEqual(board.squares.filter((b) => b.accessibilityLabel.includes("legal destination")).map((b) => b.accessibilityLabel.slice(0, 2)).sort(), ["e3", "e4"]);
  assert.match(board.text, /e2 selected · tap a marked square/);
  board.press("e5 "); // not a destination, and not tappable
  assert.equal(board.square("e5").disabled, true);
  assert.deepEqual(board.calls, { moves: [], selected: [], promotions: [] });
  board.press("e2 "); // tapping the picked piece puts it down
  board.press("g1 "); // tapping another of your pieces picks that one instead
  assert.deepEqual(board.calls.selected, [null, "g1"]);
  board.press("e4 ");
  // Over the network a move that is not a promotion has no promotion field at all.
  assert.deepEqual(board.calls.moves, [{ from: "e2", to: "e4" }]);
  assert.doesNotThrow(() => applyMove("chess", state, 0, board.calls.moves[0]));
});

test("Chess board: marks the last move and check, and words the status for each viewer", () => {
  const draw = runtime(), { view } = play(["e2e4", "d7d5", "f1b5"]);
  const black = draw(view(1));
  const marked = (board, word) => board.squares.filter((b) => b.accessibilityLabel.includes(word)).map((b) => b.accessibilityLabel.slice(0, 2)).sort();
  assert.deepEqual(marked(black, "last move"), ["b5", "f1"]);
  assert.deepEqual(marked(black, "in check"), ["e8"]);
  assert.match(black.text, /Check! Move your king, block or capture/);
  assert.match(black.text, /1\. e4 d5 2\. Bb5\+/);
  assert.match(draw(view(0)).text, /Black is in check/);
  assert.match(draw(view(-1)).text, /Black is in check/);

  // A server from before `lastMove` still gets the destination marked.
  const older = view(1);
  delete older.table.state.lastMove;
  assert.deepEqual(marked(draw(older), "last move"), ["b5"]);
});

test("Chess board: each player's bar shows what they captured and who is ahead", () => {
  const draw = runtime(), { view } = play(["e2e4", "d7d5", "e4d5", "d8d5", "b1c3", "d5g2", "f1g2"]);
  assert.deepEqual(draw(view(0)).bars, ["Black, Bob. Captured 2 pieces", "White, You. Captured 2 pieces, ahead by 8"]);
  assert.deepEqual(draw(view(1)).bars, ["White, Alice. Captured 2 pieces, ahead by 8", "Black, You. Captured 2 pieces"]);
  assert.match(draw(view(0)).text, /\+8/);
});

test("Chess board: promotion offers four pieces and sends the chosen one", () => {
  const draw = runtime(), chess = new Chess("7k/P7/8/8/8/8/8/7K w - - 0 1");
  const base = play([]).view(0);
  const promoting = (extra) => ({ ...base, table: { ...base.table, state: { ...base.table.state, chessBoard: chess.board().flat().map((p) => (p ? p.color + p.type : null)), legal: chess.moves({ verbose: true }).map((m) => ({ from: m.from, to: m.to, promotion: m.promotion })) } }, ...extra });
  let board = draw(promoting());
  assert.deepEqual(board.choices.map((b) => b.accessibilityLabel), ["Promote to queen", "Promote to rook", "Promote to bishop", "Promote to knight"]);
  assert.equal(board.choices[0].accessibilityState.selected, true);
  board.press("Promote to knight");
  assert.deepEqual(board.calls.promotions, ["n"]);
  for (const piece of ["q", "r", "b", "n"]) {
    board = draw(promoting({ selected: "a7", promotion: piece }));
    board.press("a8 ");
    assert.deepEqual(board.calls.moves, [{ from: "a7", to: "a8", promotion: piece }]);
    assert.equal(new Chess(chess.fen()).move(board.calls.moves[0]).promotion, piece);
  }
});

test("Chess board: a finished game names the winner and accepts no more taps", () => {
  const draw = runtime(), { view, state } = play(["f2f3", "e7e5", "g2g4", "d8h4"]);
  assert.equal(state.result, "Checkmate");
  for (const seat of [0, 1, -1]) {
    const board = draw({ ...view(seat), busy: true });
    assert.match(board.text, /Checkmate · Black wins/);
    assert.ok(board.squares.every((b) => b.disabled));
    assert.ok(board.square("e1").accessibilityLabel.includes("in check"));
  }
});
