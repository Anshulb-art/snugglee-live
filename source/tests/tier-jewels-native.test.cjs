const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function runtime() {
  const modules = new Map([
    ['react', React],
    ['react/jsx-runtime', require('react/jsx-runtime')],
    ['react-native', { View: 'View', Image: 'Image', Text: 'Text', StyleSheet: { create: s => s } }],
    ['react-native-svg', {
      __esModule: true, default: 'Svg', G: 'G', Path: 'Path', Circle: 'Circle', Defs: 'Defs',
      LinearGradient: 'LinearGradient', Stop: 'Stop',
    }],
    ['./nobilityRanks', require('../src/components/nobilityRanks')],
  ]);
  for (const name of ['RankJewels', 'NobilityArt', 'TierEmblem']) {
    const file = path.resolve(__dirname, '../src/components', name + '.tsx');
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    } }).outputText;
    const exports = {};
    new Function('require', 'exports', code)(id => {
      if (id.endsWith('.png')) return id;
      assert(modules.has(id), 'unexpected module ' + id);
      return modules.get(id);
    }, exports);
    modules.set('./' + name, exports);
  }
  return {...modules.get('./TierEmblem'), ...modules.get('./NobilityArt')};
}

test('VIP and Nobility use 16 distinct cuts at profile, tab and hero sizes', async () => {
  const { TierEmblem } = runtime();
  const levels = ['Knight', 'Baron', 'Viscount', 'Count', 'Marquis', 'Duke', 'Prince', 'Sovereign'];
  const vip = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'].map(n => 'VIP ' + n);
  const items = [...vip, ...levels];
  let tree;
  try {
    for (const size of [30, 56, 120]) {
      const row = React.createElement(React.Fragment, {}, ...items.map((name, i) =>
        React.createElement(TierEmblem, { key: name, kind: i < 8 ? 'vip' : 'aristocracy', tier: i % 8 + 1, size })));
      await act(() => {
        if (tree) tree.update(row);
        else tree = create(row);
      });
      const cuts = new Set(), ids = new Set();
      assert.equal(tree.root.findAllByType('Svg').length, 16);
      for (const name of items) {
        const card = tree.root.findByProps({ accessibilityLabel: name, accessibilityRole: 'image' });
        const art = card.findByType('Svg');
        assert.equal(art.props.width, size);
        assert.equal(art.props.height, size);
        assert.equal(art.props.pointerEvents, 'none');
        const gradients = new Set(art.findAllByType('LinearGradient').map(g => g.props.id));
        for (const id of gradients) {
          assert(!ids.has(id), 'adjacent emblems must have independent gradients');
          ids.add(id);
        }
        const paths = art.findAllByType('Path');
        for (const {props} of paths) {
          assert.doesNotMatch(props.d, /NaN|undefined|Infinity/);
          for (const paint of [props.fill, props.stroke]) {
            if (paint?.startsWith('url(')) assert(gradients.has(paint.slice(5, -1)));
          }
        }
        cuts.add(paths.map(p => p.props.d).join('|'));
      }
      assert.equal(cuts.size, items.length, 'the artwork itself must distinguish the tiers');
    }
  } finally { if (tree) await act(() => tree.unmount()); }
});

test('missing rank cannot create a decorative crest or a membership label', async () => {
  const { NobilityCrest, MembershipBadge, NobilityFrame } = runtime();
  let tree;
  try {
    await act(() => {
      tree = create(React.createElement(React.Fragment, {},
        React.createElement(NobilityCrest, { tier: 0, size: 32 }),
        React.createElement(MembershipBadge, { kind: 'vip', tier: 0 }),
        React.createElement(NobilityFrame, { tier: 8, size: 50 })));
    });
    assert.equal(tree.toJSON(), null);
    await act(() => tree.update(React.createElement(NobilityFrame, {tier: 5, size: 50})));
    assert.match(tree.root.findByType('Image').props.source, /nobility\/frames\/marquis\.png$/);
  } finally { if (tree) await act(() => tree.unmount()); }
});
