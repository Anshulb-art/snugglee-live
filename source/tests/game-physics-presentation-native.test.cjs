const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const React = require('react'), { create, act } = require('react-test-renderer');
const { initialState, publicState, applyMove } = require('./game-engine-loader.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;

function runtime() {
  const cache = new Map();
  const rn = { View: 'View', Text: 'Text', Pressable: 'Button', StyleSheet: { create: s => s },
    AccessibilityInfo: { isReduceMotionEnabled: async () => true, addEventListener: () => ({ remove() {} }) } };
  const svg = { __esModule: true, default: 'Svg' };
  for (const name of ['Circle', 'ClipPath', 'Defs', 'G', 'Image', 'Line', 'LinearGradient', 'Path', 'RadialGradient', 'Rect', 'Stop', 'Text']) svg[name] = name === 'Text' ? 'SvgText' : name;
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const m = { exports: {} }; cache.set(file, m);
    const req = id => {
      if (id === 'react-native') return rn;
      if (id === 'react-native-svg') return svg;
      if (/\.(jpg|png)$/.test(id)) return id;
      if (id.startsWith('.')) {
        const base = path.resolve(path.dirname(file), id);
        for (const ext of ['.ts', '.tsx']) if (fs.existsSync(base + ext)) return load(base + ext);
      }
      return require(id);
    };
    new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022,
    } }).outputText)(m, m.exports, req);
    return m.exports;
  }
  return load;
}
const fixture = (game, state, uid = 'a') => ({ id: `${game}-presentation`, game_key: game, status: state.result ? 'finished' : 'running', version: 1,
  players: [{ id: 'a', name: 'Alexandra with a long name' }, { id: 'b', name: 'Sam' }], state: publicState(game, state, uid === 'a' ? 0 : 1, true) });
const label = (tree, value) => tree.root.findByProps({ accessibilityLabel: value });

test('Carrom presentation retains square touch coordinates and legal full-width controls at 320 dp', async () => {
  const { CarromBoard } = runtime()(path.resolve(__dirname, '../src/gaming/CarromBoard.tsx'));
  const state = initialState('carrom'), moves = []; let tree;
  try {
    await act(async () => { tree = create(React.createElement(CarromBoard, { table: fixture('carrom', state), uid: 'a', busy: false, onMove: m => moves.push(m) })); });
    const board = label(tree, 'Carrom board. Drag on the board to aim your striker.');
    assert.equal(board.props.style.aspectRatio, 1);
    await act(() => board.props.onLayout({ nativeEvent: { layout: { width: 320 } } }));
    await act(() => board.props.onResponderGrant({ nativeEvent: { locationX: 80, locationY: 257.6 } }));
    const power = label(tree, 'Power');
    await act(() => power.props.onLayout({ nativeEvent: { layout: { width: 280 } } }));
    await act(() => power.props.onResponderGrant({ nativeEvent: { locationX: 270 } }));
    await act(() => label(tree, 'Aim').props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
    await act(() => label(tree, 'Shoot striker').props.onPress());
    assert.deepEqual(moves[0], { action: 'shoot', position: 250, angle: 8, power: 1 });
    assert.doesNotThrow(() => applyMove('carrom', state, 0, moves[0]));
    for (const title of ['Striker', 'Aim', 'Power']) {
      const control = label(tree, title);
      assert.equal(control.props.style.height, 44);
    }
    const panel = tree.root.findAllByType('View').find(n => n.props.style?.padding === 12);
    assert.equal(panel.props.style.flexDirection, undefined, 'Sliders use the full control-panel width');
    assert.equal(panel.findAllByProps({ accessibilityRole: 'adjustable' }).length, 3);
  } finally { if (tree) await act(() => tree.unmount()); }
});

test('Carrom keeps obstructed striker, busy, opponent and spectator shots disabled', async () => {
  const { CarromBoard } = runtime()(path.resolve(__dirname, '../src/gaming/CarromBoard.tsx'));
  const state = initialState('carrom'); Object.assign(state.extra.pieces[1], { x: 500, y: 805 }); let tree;
  const render = (uid = 'a', busy = false) => React.createElement(CarromBoard, { table: fixture('carrom', state), uid, busy, onMove() {} });
  try {
    await act(async () => { tree = create(render()); });
    assert.equal(label(tree, 'Shoot striker').props.disabled, true);
    await act(() => label(tree, 'Striker').props.onResponderGrant({ nativeEvent: { locationX: 10 } }));
    assert.equal(label(tree, 'Shoot striker').props.disabled, false);
    for (const [uid, busy] of [['a', true], ['b', false], ['spectator', false]]) {
      await act(() => tree.update(render(uid, busy)));
      assert.equal(label(tree, 'Shoot striker').props.disabled, true);
      assert.equal(label(tree, 'Power').props.accessibilityState.disabled, true);
    }
  } finally { if (tree) await act(() => tree.unmount()); }
});

test('Two Carrom boards keep their wood, brass and coin materials scoped to each instance', async () => {
  const { CarromBoard } = runtime()(path.resolve(__dirname, '../src/gaming/CarromBoard.tsx'));
  const table = fixture('carrom', initialState('carrom')); let tree;
  try {
    await act(async () => { tree = create(React.createElement(React.Fragment, null,
      React.createElement(CarromBoard, { table, uid: 'a', busy: false, onMove() {} }),
      React.createElement(CarromBoard, { table, uid: 'b', busy: false, onMove() {} }))); });
    const ids = tree.root.findAll(n => n.props?.id && typeof n.type === 'string').map(n => n.props.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const node of tree.root.findAll(n => typeof n.type === 'string')) for (const key of ['fill', 'stroke', 'clipPath']) {
      const match = /^url\(#([^)]*)\)$/.exec(node.props[key] || '');
      if (match) assert.ok(ids.includes(match[1]), `${key} has its material definition`);
    }
    assert.ok(ids.some(id => id.endsWith('-brass')));
  } finally { if (tree) await act(() => tree.unmount()); }
});

test('Pool presentation keeps the physical table ratio, group identity and disabled precision controls', async () => {
  const { PoolBoard } = runtime()(path.resolve(__dirname, '../src/gaming/PoolBoard.tsx'));
  const state = initialState('pool'); state.extra.pool.groups = [0, 1]; state.extra.pieces[1].pocketed = true; let tree;
  try {
    await act(async () => { tree = create(React.createElement(PoolBoard, { table: fixture('pool', state), uid: 'b', busy: false, onMove() {} })); });
    const board = tree.root.findAllByType('View').find(n => n.props.onResponderGrant && n.props.style.aspectRatio);
    assert.equal(board.props.style.aspectRatio, 1000 / 1800);
    assert.equal(label(tree, '6 balls remaining').type, 'View');
    assert.equal(label(tree, '7 balls remaining').type, 'View');
    for (const title of ['Aim one degree anticlockwise', 'Aim one degree clockwise', 'Shot power']) assert.equal(label(tree, title).props.accessibilityState.disabled, true);
    assert.equal(label(tree, 'Shoot cue ball').props.disabled, true);
    assert.ok(tree.root.findAllByType('Text').some(n => n.props.children === "Alexandra with a long name's turn"));
  } finally { if (tree) await act(() => tree.unmount()); }
});
