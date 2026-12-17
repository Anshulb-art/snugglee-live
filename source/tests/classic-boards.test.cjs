const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), ts = require("typescript");
const React = require("react"), { renderToStaticMarkup } = require("react-dom/server");
const { initialState, publicState, applyMove, reversiFlips, boxEdges } = require("./game-engine-loader.cjs");

// Draws a grid game once and records its cells and the marks laid over them.
function runtime() {
  const seen = { buttons: [], views: [] }, cache = new Map();
  const flat = (v) => (Array.isArray(v) ? Object.assign({}, ...v.filter(Boolean).map(flat)) : v || {});
  const rn = {
    View: (props) => { seen.views.push(flat(props.style)); return React.createElement("div", null, props.children); },
    Text: ({ children }) => React.createElement("span", null, children), ScrollView: ({ children }) => React.createElement("div", null, children),
    Pressable: (props) => { seen.buttons.push(props); return React.createElement("div", null, props.children); },
    StyleSheet: { create: (v) => v },
  };
  const svg = { __esModule: true, default: () => null };
  for (const name of ["Circle", "ClipPath", "Defs", "Ellipse", "G", "Image", "Line", "LinearGradient", "Path", "RadialGradient", "Rect", "Stop", "Text"]) svg[name] = () => null;
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const m = { exports: {} };
    cache.set(file, m);
    const req = (id) => {
      if (id === "react-native") return rn;
      if (id === "react-native-svg") return svg;
      if (id === "expo-linear-gradient") return { LinearGradient: () => null };
      if (id === "./ExpandedBoard") return { ExpandedBoard: () => null };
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
  const { GameBoard } = load(path.resolve(__dirname, "../src/gaming/GameBoard.tsx"));
  const view = load(path.resolve(__dirname, "../src/gaming/classicView.ts"));
  const draw = (table, uid = "a") => {
    seen.buttons = []; seen.views = [];
    renderToStaticMarkup(React.createElement(GameBoard, { table, uid, busy: false, onMove() {} }));
    const labels = seen.buttons.map((b) => b.accessibilityLabel);
    return { labels, views: seen.views, marked: (word) => labels.map((l, i) => (l.includes(word) ? i : -1)).filter((i) => i >= 0) };
  };
  return { draw, view };
}
const players = [{ id: "a", name: "Alex" }, { id: "b", name: "Sam" }];
function play(key, cells) {
  let state = initialState(key);
  for (const cell of cells) state = applyMove(key, state, state.turn, { cell });
  const table = (seat) => ({ id: "t", version: 1 + cells.length, game_key: key, status: state.result ? "finished" : "running", players, state: JSON.parse(JSON.stringify(publicState(key, state, seat, !state.result))) });
  return { state, table };
}

test("Grid games: the server records the move just played and what it changed", () => {
  for (const key of ["connect4", "tictactoe", "reversi", "dots"]) assert.equal(publicState(key, initialState(key), 0, true).last, undefined, key);
  // Connect 4 reports the cell the disc landed in, not the column that was tapped.
  assert.deepEqual(play("connect4", [3]).state.last, { cell: 38 });
  assert.deepEqual(play("connect4", [3, 3]).state.last, { cell: 31 });
  assert.deepEqual(play("tictactoe", [4, 0]).state.last, { cell: 0 });
  const opening = initialState("reversi"), flips = reversiFlips(opening.board, 19, 0);
  assert.ok(flips.length > 0);
  assert.deepEqual(play("reversi", [19]).state.last, { cell: 19, also: flips });
  // Dots: the fourth edge of a box reports the box it closed; other edges report none.
  const [top, bottom, left, right] = boxEdges(0);
  assert.deepEqual(play("dots", [top, bottom, left]).state.last, { cell: left, also: [] });
  const closed = play("dots", [top, bottom, left, right]);
  assert.deepEqual(closed.state.last, { cell: right, also: [0] });
  assert.equal(closed.state.boxes[0], closed.state.turn, "the player who closed it moves again");
  // Every seat and a spectator receive it, and it survives being saved.
  for (const seat of [0, 1, -1]) assert.deepEqual(closed.table(seat).state.last, { cell: right, also: [0] });
});

test("Grid games: winning lines are found in every direction and nowhere else", () => {
  const { view } = runtime();
  const board = (rows, cols, cells) => { const b = Array(rows * cols).fill(-1); for (const [player, list] of Object.entries(cells)) for (const i of list) b[i] = Number(player); return b; };
  assert.deepEqual(view.winningCells(board(6, 7, { 0: [35, 36, 37, 38] }), 6, 7, 4), [35, 36, 37, 38]);
  assert.deepEqual(view.winningCells(board(6, 7, { 1: [14, 21, 28, 35] }), 6, 7, 4), [14, 21, 28, 35]);
  assert.deepEqual(view.winningCells(board(6, 7, { 0: [38, 32, 26, 20] }), 6, 7, 4), [20, 26, 32, 38]);
  assert.deepEqual(view.winningCells(board(6, 7, { 0: [35, 29, 23, 17] }), 6, 7, 4), [17, 23, 29, 35]);
  // Five in a row lights all five; a row that wraps round the edge of the board is not a line.
  assert.deepEqual(view.winningCells(board(6, 7, { 0: [35, 36, 37, 38, 39] }), 6, 7, 4), [35, 36, 37, 38, 39]);
  assert.deepEqual(view.winningCells(board(6, 7, { 0: [33, 34, 35, 36] }), 6, 7, 4), []);
  assert.deepEqual(view.winningCells(board(6, 7, { 0: [35, 36, 37], 1: [38] }), 6, 7, 4), []);
  assert.deepEqual(view.winningCells(board(3, 3, { 1: [2, 4, 6] }), 3, 3, 3), [2, 4, 6]);
  assert.deepEqual(view.winningCells(board(3, 3, { 0: [0, 1], 1: [2] }), 3, 3, 3), []);
  for (const odd of [undefined, [], Array(41).fill(0)]) assert.deepEqual(view.winningCells(odd, 6, 7, 4), []);
  assert.deepEqual(view.classicLast({ last: { cell: 5, also: [1, -1, 2.5, 3] }, board: [] }), { cell: 5, also: [1, 3] });
  for (const last of [undefined, null, {}, { cell: -1 }, { cell: 1.5 }, { cell: "3" }]) assert.equal(view.classicLast({ last, board: [] }), null);
});

test("Connect 4 and Tic-Tac-Toe boards mark the last move and light the winning line", () => {
  const { draw } = runtime();
  const mid = draw(play("connect4", [3, 3, 4]).table(1), "b");
  assert.equal(mid.labels.length, 42);
  assert.deepEqual(mid.marked("last move"), [39]);
  assert.deepEqual(mid.marked("winning line"), []);
  assert.ok(mid.labels[39].startsWith("Column 5 player 1"), "existing label wording is kept in front");

  const won = play("connect4", [0, 1, 0, 1, 0, 1, 0]);
  assert.equal(won.state.result, "Four connected");
  for (const [seat, uid] of [[0, "a"], [1, "b"], [-1, "watcher"]]) {
    const board = draw(won.table(seat), uid);
    assert.deepEqual(board.marked("winning line"), [14, 21, 28, 35]);
    assert.deepEqual(board.marked("last move"), [14]);
  }
  const oxo = draw(play("tictactoe", [0, 3, 1, 4, 2]).table(0));
  assert.deepEqual(oxo.marked("winning line"), [0, 1, 2]);
  assert.deepEqual(oxo.marked("last move"), [2]);
  // A drawn game lights nothing.
  const drawn = play("tictactoe", [0, 1, 2, 4, 3, 5, 7, 6, 8]);
  assert.equal(drawn.state.result, "Draw");
  assert.deepEqual(draw(drawn.table(0)).marked("winning line"), []);
});

test("Reversi marks the disc just placed and each disc it turned; Dots marks the edge and the box it closed", () => {
  const { draw } = runtime();
  const game = play("reversi", [19]), flips = game.state.last.also;
  const reversi = draw(game.table(1), "b");
  assert.equal(reversi.labels.length, 64);
  assert.deepEqual(reversi.marked("last move"), [19]);
  assert.equal(reversi.views.filter((v) => v.width === 7 && v.height === 7).length, flips.length, "one small mark on each turned disc");

  const [top, bottom, left, right] = boxEdges(0);
  const open = draw(play("dots", [top, bottom, left]).table(1), "b");
  assert.equal(open.labels.filter((l) => l.includes("last move")).length, 1);
  assert.match(open.labels.find((l) => l.includes("last move")), new RegExp(`edge ${left + 1}, last move$`));
  assert.equal(open.views.filter((v) => v.borderWidth === 2.5).length, 0);
  const shut = draw(play("dots", [top, bottom, left, right]).table(1), "b");
  assert.match(shut.labels.find((l) => l.includes("last move")), new RegExp(`edge ${right + 1}, last move$`));
  assert.equal(shut.views.filter((v) => v.borderWidth === 2.5).length, 1, "the box just closed stands out");
});

test("Grid boards still draw, without marks, for a server that does not send the last move", () => {
  const { draw } = runtime();
  for (const [key, cells, count] of [["connect4", [3, 3, 4], 42], ["reversi", [19], 64], ["tictactoe", [4, 0], 9], ["dots", [0, 3], 49]]) {
    const table = play(key, cells).table(0);
    delete table.state.last;
    const board = draw(table);
    assert.equal(board.labels.length, count, key);
    assert.deepEqual(board.marked("last move"), [], key);
  }
});
