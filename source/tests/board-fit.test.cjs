const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), ts = require("typescript");
const React = require("react"), { renderToStaticMarkup } = require("react-dom/server");
const { transition, projectMatch, GAME_KEYS } = require("./game-engine-loader.cjs");

// Loads app files with plain stand-ins for the phone's building blocks and
// records, in drawing order, every box that can be touched or has a label.
function runtime() {
  const seen = { order: [] }, cache = new Map();
  const flat = (style) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
  const box = (props) => {
    if (props.accessibilityLabel || props.onResponderGrant) seen.order.push({ kind: "view", label: props.accessibilityLabel, role: props.accessibilityRole, raw: props.style, style: flat(props.style), touch: !!props.onResponderGrant });
    return React.createElement("div", null, props.children);
  };
  const rn = {
    View: box, ScrollView: box, Text: ({ children }) => React.createElement("span", null, children),
    Pressable: (props) => { seen.order.push({ kind: "button", label: props.accessibilityLabel, disabled: !!props.disabled }); return React.createElement("div", null, props.children); },
    StyleSheet: { create: (v) => v },
    AccessibilityInfo: { isReduceMotionEnabled: async () => true, addEventListener: () => ({ remove() {} }) },
  };
  const shape = () => (props) => React.createElement("g", null, props.children);
  const svg = { __esModule: true, default: shape() };
  for (const name of ["Circle", "ClipPath", "Defs", "Ellipse", "G", "Line", "LinearGradient", "Path", "RadialGradient", "Rect", "Stop", "Text", "Polygon", "Polyline", "Image", "Pattern", "Mask", "Use"]) svg[name] = shape();
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const m = { exports: {} };
    cache.set(file, m);
    const req = (id) => {
      if (id === "react-native") return rn;
      if (id === "react-native-svg") return svg;
      if (/\.(png|jpe?g|webp)$/.test(id)) return 1;
      if (id.startsWith(".")) {
        const base = path.resolve(path.dirname(file), id);
        for (const ext of [".ts", ".tsx"]) if (fs.existsSync(base + ext)) return load(base + ext);
      }
      return require(id);
    };
    const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
    new Function("module", "exports", "require", "requestAnimationFrame", "cancelAnimationFrame", code)(m, m.exports, req, () => 0, () => {});
    return m.exports;
  }
  const file = (name) => load(path.resolve(__dirname, "../src/gaming", name));
  const draw = (element) => { seen.order = []; renderToStaticMarkup(element); return seen.order; };
  return { file, draw };
}

const fit = runtime().file("boardFit.ts");
const pace = runtime().file("refreshPace.ts");
const players = ["a", "b"].map((id, i) => ({ id: `00000000-0000-4000-8000-00000000000${i}`, name: id === "a" ? "Alexandra with a long name" : "Sam" }));
function started(game) {
  const room = "bf34a82f-aa95-4652-8509-1118b568d6be", settings = { paid_enabled: false, coin_entry: 10, crystal_entry: 1 }, free = { currency: "free", price: 0 };
  let g = null, now = Date.UTC(2026, 1, 1);
  const step = (p, cmd) => { g = JSON.parse(JSON.stringify({ ...transition(g, players[p], p === 0, room, { matchId: g?.id, version: g?.version, ...cmd }, settings, now), version: (g?.version || 0) + 1 })); now += 400; };
  step(0, { action: "create", game, ...free }); step(1, { action: "join", ...free }); step(0, { action: "start" });
  return g;
}
const tableFor = (g, seat) => JSON.parse(JSON.stringify(projectMatch(g, players[seat].id)));

// Real screens in points: width, and the height left between the status bar and the home bar.
const PHONES = [[320, 544], [360, 616], [375, 647], [393, 759], [412, 861], [430, 839], [440, 863]];
const WIDE = [[600, 912], [768, 976], [880, 696], [1024, 720]];

test("Upright phones keep full-width boards; tablets, foldables and sideways screens get a board that fits", () => {
  for (const game of GAME_KEYS) for (const [w, h] of PHONES) assert.equal(fit.boardMaxWidth(game, w, h), undefined, `${game} on a ${w} wide phone`);
  for (const [w, h] of WIDE) {
    for (const game of ["chess", "checkers", "ludo", "memory", "mines", "reversi", "snakes", "tictactoe"]) {
      const cap = fit.boardMaxWidth(game, w, h);
      assert.ok(cap >= 380 && cap <= 720, `${game} ${w}x${h} → ${cap}`);
    }
    // Pool and carrom size themselves, and card games do not grow with the width.
    for (const game of ["pool", "carrom", "hearts", "spades", "dice"]) assert.equal(fit.boardMaxWidth(game, w, h), undefined);
  }
  // A chess board on a tablet held upright: the whole match fits under the bars.
  const chess = fit.boardMaxWidth("chess", 768, 976);
  assert.ok(chess + 244 + fit.HUB_BARS + 24 <= 976, `chess column ${chess}`);
  // Sideways on a foldable the same board would be 692 points tall on a 696 point screen.
  assert.ok(fit.boardMaxWidth("chess", 880, 696) < 500);
  assert.equal(fit.boardMaxWidth("chess", 768, 0), undefined);
});

test("The pool table leaves its shot controls on screen and never outgrows the column", () => {
  assert.equal(fit.poolLayout(null), null);
  assert.equal(fit.poolLayout({ width: 0, height: 700 }), null);
  for (const [w, h] of [...PHONES, ...WIDE]) {
    const column = fit.columnWidth(w), layout = fit.poolLayout({ width: w, height: h });
    assert.ok(layout.tableWidth >= 190 && layout.tableWidth <= column, `${w}x${h} table ${layout.tableWidth}`);
    if (layout.side) {
      assert.ok(layout.sideWidth >= 88, `${w}x${h} cards column ${layout.sideWidth}`);
      assert.ok(layout.tableWidth + 10 + layout.sideWidth <= column + 0.5, `${w}x${h} row fits the column`);
    }
    // Unless the table is already at its smallest, table + hint + controls fit under the bars.
    if (layout.side && layout.tableWidth > 200) assert.ok(layout.tableWidth / fit.POOL_RATIO + 192 + fit.HUB_BARS <= h + 1, `${w}x${h} fits`);
  }
  assert.equal(fit.poolLayout({ width: 393, height: 759 }).side, true);
  assert.equal(fit.poolLayout({ width: 280, height: 500 }).side, false, "A very narrow screen keeps the cards above the table");
});

test("The carrom board shrinks only on short screens", () => {
  assert.equal(fit.carromBoardWidth(null), undefined);
  assert.equal(fit.carromBoardWidth({ width: 393, height: 759 }), undefined, "Common phones keep the full board");
  assert.equal(fit.carromBoardWidth({ width: 440, height: 863 }), undefined);
  assert.equal(fit.carromBoardWidth({ width: 360, height: 616 }), 245);
  assert.equal(fit.carromBoardWidth({ width: 320, height: 544 }), 240, "Never below a playable size");
  assert.ok(fit.carromBoardWidth({ width: 880, height: 696 }) <= 696 - fit.HUB_BARS - 245);
});

test("In the game screen the pool table and all of its controls share one layout", () => {
  const r = runtime(), { PoolBoard } = r.file("PoolBoard.tsx"), { BoardRoomContext } = r.file("boardFit.ts");
  const table = tableFor(started("pool"), 0), props = { table, uid: players[0].id, busy: false, onMove() {} };
  const plain = r.draw(React.createElement(PoolBoard, props));
  const room = { width: 393, height: 759 }, layout = fit.poolLayout(room);
  const fitted = r.draw(React.createElement(BoardRoomContext.Provider, { value: room }, React.createElement(PoolBoard, { ...props, availableHeight: room.height })));
  const cloth = (list) => list.find((x) => x.touch && x.style.aspectRatio);
  // Outside the game screen nothing changes: the table is still the plain full-width style.
  assert.equal(cloth(plain).raw.aspectRatio, 1000 / 1800);
  assert.equal(cloth(plain).style.maxWidth, undefined);
  assert.equal(cloth(fitted).style.maxWidth, layout.tableWidth);
  assert.equal(cloth(fitted).style.aspectRatio, 1000 / 1800);
  // Rearranging loses no control and duplicates none.
  const names = (list) => list.filter((x) => x.label).map((x) => x.label).sort();
  assert.deepEqual(names(fitted), names(plain));
  for (const label of ["Shot power", "Shoot cue ball", "Aim one degree anticlockwise", "Aim one degree clockwise"]) assert.equal(fitted.filter((x) => x.label === label).length, 1, label);
  assert.equal(fitted.find((x) => x.label === "Shoot cue ball").disabled, false);
  // A narrow screen keeps the cards above the table and still sizes the table.
  const narrow = r.draw(React.createElement(BoardRoomContext.Provider, { value: { width: 280, height: 500 } }, React.createElement(PoolBoard, props)));
  assert.equal(cloth(narrow).style.maxWidth, fit.poolLayout({ width: 280, height: 500 }).tableWidth);
  assert.deepEqual(names(narrow), names(plain));
});

test("Carrom puts the shoot button straight under the board and fits the board to short screens", () => {
  const r = runtime(), { CarromBoard } = r.file("CarromBoard.tsx"), { BoardRoomContext } = r.file("boardFit.ts");
  const table = tableFor(started("carrom"), 0), props = { table, uid: players[0].id, busy: false, onMove() {} };
  const plain = r.draw(React.createElement(CarromBoard, props));
  const labels = plain.filter((x) => x.label).map((x) => x.label);
  const board = labels.findIndex((l) => l.startsWith("Carrom board")), shoot = labels.indexOf("Shoot striker");
  assert.ok(board >= 0 && shoot > board);
  for (const slider of ["Striker", "Aim", "Power"]) assert.ok(labels.indexOf(slider) > shoot, `${slider} comes after the shoot button`);
  assert.equal(plain.filter((x) => x.role === "adjustable").length, 3);
  assert.equal(plain.find((x) => x.touch && x.style.aspectRatio === 1).raw.aspectRatio, 1, "Plain style outside the game screen");
  const short = r.draw(React.createElement(BoardRoomContext.Provider, { value: { width: 360, height: 616 } }, React.createElement(CarromBoard, props)));
  assert.equal(short.find((x) => x.touch && x.style.aspectRatio === 1).style.maxWidth, 245);
  const tall = r.draw(React.createElement(BoardRoomContext.Provider, { value: { width: 393, height: 759 } }, React.createElement(CarromBoard, props)));
  assert.equal(tall.find((x) => x.touch && x.style.aspectRatio === 1).style.maxWidth, undefined);
});

test("The table refreshes fastest while waiting for someone else's move", () => {
  const table = tableFor(started("chess"), 0), turn = table.state.turn;
  assert.equal(pace.refreshDelay(table, players[turn].id), pace.REFRESH_ON_TURN);
  assert.equal(pace.refreshDelay(table, players[1 - turn].id), pace.REFRESH_WAITING);
  assert.equal(pace.refreshDelay(table, "someone-watching"), pace.REFRESH_IDLE);
  assert.equal(pace.refreshDelay({ ...table, status: "lobby" }, players[0].id), pace.REFRESH_IDLE);
  assert.equal(pace.refreshDelay({ ...table, status: "finished" }, players[0].id), pace.REFRESH_IDLE);
  assert.equal(pace.refreshDelay(null, players[0].id), pace.REFRESH_IDLE);
  assert.ok(pace.REFRESH_WAITING < pace.REFRESH_IDLE && pace.REFRESH_WAITING >= 1000, "Fast, but never a flood of requests");
});

test("The game screen passes its room to the board and uses the paced refresh", () => {
  const hub = fs.readFileSync(path.resolve(__dirname, "../src/gaming/BoardGameHub.tsx"), "utf8");
  assert.match(hub, /<BoardRoomContext\.Provider value=\{room\}>/);
  assert.match(hub, /maxWidth: boardMaxWidth\(table\.game_key, room\.width, room\.height\)/);
  assert.match(hub, /setTimeout\(poll, refreshDelay\(latest\.current\?\.match, uid\)\)/);
  assert.doesNotMatch(hub, /setTimeout\(poll, 2500\)/);
});

test("Screens that start at the very top leave room for the status area, and the home banner follows the window", () => {
  for (const [name, gap] of [["ExploreScreen", 54], ["LiveScreen", 54], ["HelpCenterScreen", 52], ["RankingsScreen", 48]]) {
    const source = fs.readFileSync(path.resolve(__dirname, `../src/screens/${name}.tsx`), "utf8");
    assert.match(source, /useSafeAreaInsets\(\)\.top/, name);
    assert.ok(source.includes(`paddingTop: Math.max(${gap}, topInset + 12)`), name);
  }
  const banner = fs.readFileSync(path.resolve(__dirname, "../src/components/HomeHeroCarousel.tsx"), "utf8");
  assert.doesNotMatch(banner, /Dimensions\.get\(/, "A width read once at start-up is wrong after a fold or rotation");
  assert.match(banner, /useWindowDimensions\(\)\.width/);
});
