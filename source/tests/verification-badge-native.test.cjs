const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const React = require('react'), { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function runtime() {
  const assets = [], cache = new Map();
  const svg = { __esModule: true, default: 'Svg', Circle: 'Circle', Path: 'Path' };
  function load(name) {
    if (cache.has(name)) return cache.get(name);
    const module = { exports: {} };
    const file = path.resolve(__dirname, '../src/components', name + '.tsx');
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
      module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
      target: ts.ScriptTarget.ES2022,
    } }).outputText;
    new Function('require', 'module', 'exports', code)((id) => {
      if (id === 'react' || id === 'react/jsx-runtime') return require(id);
      if (id === 'react-native') return { View: 'View', Text: 'Text', Image: 'Image', StyleSheet: { create: (v) => v, absoluteFill: {} } };
      if (id === 'react-native-svg') return svg;
      if (id === './VerificationBadge') return load('VerificationBadge');
      if (id === './JewelCrest') return { JewelCrest: 'JewelCrest' };
      if (id === './GiftArtwork') return {};
      if (id === '../theme/tokens') return { colors: {} };
      if (id.endsWith('.png')) { assets.push(id); return id; }
      throw new Error('Unexpected dependency ' + id);
    }, module, module.exports);
    cache.set(name, module.exports);
    return module.exports;
  }
  return { load, assets };
}

test('verification renders a plain blue check without loading crest artwork in collections or badges', async () => {
  for (const props of [{ kind: 'verified' }, { kind: 'verified', artworkKey: 'verified' }, { kind: 'vip', artworkKey: 'verified' }]) {
    const r = runtime(), { BadgeArtwork } = r.load('PremiumArt'); let tree;
    try {
      await act(() => { tree = create(React.createElement(BadgeArtwork, { ...props, size: 88 })); });
      assert.equal(tree.root.findAllByType('Image').length, 0);
      assert.equal(tree.root.findAllByType('JewelCrest').length, 0);
      assert.deepEqual(r.assets, [], 'verified identity must not require the ornate raster atlas');
      const root = tree.root.findByProps({ accessibilityLabel: 'Verified account' });
      assert.equal(root.props.accessibilityRole, 'image');
      assert.equal(root.props.style[0].width, 88);
      assert.equal(root.props.style[0].height, 88);
      assert.equal(tree.root.findByType('Circle').props.fill, '#2298F0');
      assert.equal(tree.root.findByType('Path').props.stroke, '#FFFFFF');
    } finally { if (tree) await act(() => tree.unmount()); }
  }
});

test('premium achievement and level badges retain their original atlas cells and fallback crests', async () => {
  for (const [key, kind, col] of [['founder', 'vip', 0], ['gifter', 'gifter', 1], ['champion', 'champion', 3], ['spark', 'champion', 3]]) {
    const r = runtime(), { BadgeArtwork } = r.load('PremiumArt'); let tree;
    try {
      await act(() => { tree = create(React.createElement(BadgeArtwork, { kind, artworkKey: key, size: 80 })); });
      assert.deepEqual(r.assets, ['../../assets/badges/snugglee-identity-crests-v1.png']);
      assert.deepEqual(tree.root.findByType('Image').props.style.transform, [{ translateX: -col * 60 }]);
      assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'Verified account' }).length, 0);
    } finally { if (tree) await act(() => tree.unmount()); }
  }
  const r = runtime(), { BadgeArtwork } = r.load('PremiumArt'); let tree;
  try {
    await act(() => { tree = create(React.createElement(BadgeArtwork, { kind: 'vip', artworkKey: 'level_host_70', size: 80 })); });
    assert.equal(tree.root.findByType('Image').props.source, '../../assets/badges/snugglee-level-crests-v1.png');
    assert.deepEqual(tree.root.findByType('Image').props.style.transform, [{ translateX: -80 }, { translateY: -80 }]);
    await act(() => tree.update(React.createElement(BadgeArtwork, { kind: 'vip', size: 80 })));
    assert.equal(tree.root.findByType('JewelCrest').props.tier, 6);
    assert.equal(tree.root.findByType('JewelCrest').props.label, 'VIP');
  } finally { if (tree) await act(() => tree.unmount()); }
});

test('official labels reuse the normal verification mark without duplicate announcements', async () => {
  const r = runtime(), { OfficialTag } = r.load('OfficialTag'); let tree;
  try {
    await act(() => { tree = create(React.createElement(OfficialTag)); });
    assert.equal(tree.root.findByProps({ accessibilityLabel: 'Official account' }).props.accessible, true);
    assert.equal(tree.root.findAllByProps({ accessibilityLabel: 'Verified account' }).length, 0);
    assert.equal(tree.root.findByType('Circle').props.fill, '#2298F0');
    assert.equal(tree.root.findAllByType('Text')[0].children.join(''), 'OFFICIAL');
  } finally { if (tree) await act(() => tree.unmount()); }
});
