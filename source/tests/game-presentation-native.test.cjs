const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

const native = {
  View: 'View', Text: 'Text', Pressable: 'Pressable',
  StyleSheet: { create: value => value },
};
const cache = new Map();
function load(relative) {
  const filename = path.resolve(__dirname, relative);
  if (cache.has(filename)) return cache.get(filename).exports;
  const module = { exports: {} };
  cache.set(filename, module);
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    },
  }).outputText;
  new Function('module', 'exports', 'require', code)(module, module.exports, id => {
    if (id === 'react-native') return native;
    if (id.startsWith('.')) {
      const resolved = path.resolve(path.dirname(filename), id);
      for (const extension of ['.ts', '.tsx']) {
        if (fs.existsSync(resolved + extension)) return load(resolved + extension);
      }
    }
    return require(id);
  });
  return module.exports;
}
const { games } = load('../src/gaming/catalog.ts');
const { gamePresentation, gamePlayerColors } = load('../src/gaming/gamePresentation.ts');
const { GamePresentationProvider, Button, ScoreRow } = load('../src/gaming/BoardPrimitives.tsx');
const flatten = style => Array.isArray(style)
  ? Object.assign({}, ...style.map(flatten))
  : (style || {});
const button = (title, extra = {}) => React.createElement(Button, { title, onPress() {}, ...extra });
const provider = (game, children) => React.createElement(GamePresentationProvider, { game }, children);
function fixture(game) {
  return {
    game_key: game,
    players: [{ id: 'one', name: 'Aria' }, { id: 'two', name: '' }],
    state: { turn: 1, extra: { scores: [27, 0] } },
  };
}
function luminance(color) {
  assert.match(color, /^#[0-9a-f]{6}$/i, 'text contrast needs an opaque RGB color');
  const values = color.slice(1).match(/../g).map(value => parseInt(value, 16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}
function contrast(a, b) {
  const first = luminance(a), second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

test('the mounted game provider updates real default and selected controls for all 25 games', async () => {
  const surfaces = new Set();
  let tree;
  for (const { key } of games) {
    const content = provider(key, React.createElement(React.Fragment, null,
      button('Play'), button('Chosen', { selected: true }),
    ));
    await act(() => { if (tree) tree.update(content); else tree = create(content); });
    const [normal, selected] = tree.root.findAllByType('Pressable');
    const material = gamePresentation(key);
    assert.equal(flatten(normal.props.style).backgroundColor, material.surface, `${key} default material`);
    assert.equal(flatten(normal.findByType('Text').props.style).color, material.text);
    assert.equal(flatten(selected.props.style).backgroundColor, material.raised, `${key} selected material`);
    assert.equal(flatten(selected.props.style).borderColor, material.accent);
    assert.equal(flatten(selected.findByType('Text').props.style).color, material.light);
    assert.ok(flatten(normal.props.style).minHeight >= 44, 'controls keep a usable native hit area');
    surfaces.add(flatten(normal.props.style).backgroundColor);
  }
  assert.equal(surfaces.size, 25, 'games must not silently fall back to one shared control palette');
  await act(() => tree.unmount());
});

test('game buttons expose selection and disabled state and reject disabled presses', async () => {
  let tree, presses = 0;
  await act(() => {
    tree = create(provider('fruit', button('Swap fruit', {
      selected: true, onPress: () => { presses++; },
    })));
  });
  let control = tree.root.findByType('Pressable');
  assert.equal(control.props.accessibilityRole, 'button');
  assert.equal(control.props.accessibilityLabel, 'Swap fruit');
  assert.deepEqual(control.props.accessibilityState, { disabled: false, selected: true });
  await act(() => control.props.onPress());
  assert.equal(presses, 1);
  await act(() => tree.update(provider('fruit', button('Swap fruit', {
    selected: true, disabled: true, onPress: () => { presses++; },
  }))));
  control = tree.root.findByType('Pressable');
  assert.equal(control.props.disabled, true);
  assert.deepEqual(control.props.accessibilityState, { disabled: true, selected: true });
  await act(() => control.props.onPress());
  assert.equal(presses, 1, 'an inactive control cannot submit another move');
  await act(() => tree.unmount());
});

test('ScoreRow follows the table material and preserves names, scores and the turn highlight', async () => {
  let tree;
  for (const { key } of games) {
    const content = provider('pool', React.createElement(ScoreRow, { table: fixture(key) }));
    await act(() => { if (tree) tree.update(content); else tree = create(content); });
    const rows = tree.toJSON().children;
    const material = gamePresentation(key), colors = gamePlayerColors(key);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows.map(row => row.children[0].children[0]), ['Aria', 'Seat 2']);
    assert.deepEqual(rows.map(row => row.children[1].children[0]), ['27', '0']);
    assert.equal(flatten(rows[0].props.style).backgroundColor, material.surface, `${key} scoreboard material`);
    assert.equal(flatten(rows[1].props.style).borderColor, colors[1 % colors.length], `${key} active player`);
    assert.equal(flatten(rows[1].children[1].props.style).color, material.light);
  }
  await act(() => tree.unmount());
});

test('rendered enabled control labels and scoreboard text meet 4.5 to 1 contrast in every theme', async () => {
  let tree;
  for (const { key } of games) {
    await act(() => {
      const content = provider(key, React.createElement(React.Fragment, null,
        button('Play'), button('Selected', { selected: true }),
        React.createElement(ScoreRow, { table: fixture(key) }),
      ));
      if (tree) tree.update(content); else tree = create(content);
    });
    for (const control of tree.root.findAllByType('Pressable')) {
      const background = flatten(control.props.style).backgroundColor;
      const foreground = flatten(control.findByType('Text').props.style).color;
      const ratio = contrast(foreground, background);
      assert.ok(ratio >= 4.5, `${key} ${control.props.accessibilityLabel}: ${ratio.toFixed(3)}:1`);
    }
    const score = tree.root.findByType(ScoreRow).findAllByType('View').slice(1);
    for (const card of score) {
      const background = flatten(card.props.style).backgroundColor;
      for (const label of card.findAllByType('Text')) {
        const ratio = contrast(flatten(label.props.style).color, background);
        assert.ok(ratio >= 4.5, `${key} scoreboard ${label.children.join('')}: ${ratio.toFixed(3)}:1`);
      }
    }
  }
  await act(() => tree.unmount());
});
