const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

const code = ts.transpileModule(fs.readFileSync('src/screens/BadgesScreen.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 }
}).outputText;
const level = (track, n) => ({
  id: track + n, name: track + ' Level ' + n, artwork_key: 'level_' + track.toLowerCase() + '_' + n,
  rarity: n === 100 ? 'mythic' : 'rare', active: true
});
const badge = (badge_id, equipped = false) => ({ badge_id, equipped, acquired_at: '2026-09-10' });
const catalog = [
  level('Host', 10), level('Host', 100), level('Host', 20), level('Gifter', 10), level('User', 10),
  { id: 'check', name: 'Verified', artwork_key: 'verified', rarity: 'epic' },
  { id: 'host', name: 'Rising Host', artwork_key: 'verified', rarity: 'rare' }
];
function mount(options = {}) {
  const account = { profile: { id: 'a', verified: false }, levels: { host_level: 12, user_level: 4 } };
  const writes = [], alerts = [];
  const supabase = { from(table) {
    const rows = table === 'badge_catalog' ? catalog : options.owned || [];
    const query = { select: () => query, eq: () => query, order: () => query, then(ok, fail) {
      return Promise.resolve(options.gate).then(() => ok({
        data: rows.map(row => ({ ...row })), error: options.error || null
      }), fail);
    } };
    return query;
  } };
  const modules = {
    'react-native': {
      Pressable: 'Button', Text: 'Text', ScrollView: 'Scroll', ActivityIndicator: 'Spinner', View: 'View',
      Alert: { alert: (...args) => alerts.push(args) },
      StyleSheet: { create: obj => obj, absoluteFill: { position: 'absolute' } },
      useWindowDimensions: () => ({ width: options.width || 360, fontScale: options.scale || 1 })
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 28, left: 0, right: 0, bottom: 42 }) },
    'react-native-svg': { __esModule: true, default: 'Svg', Circle: 'Circle', Path: 'Path' },
    'expo-linear-gradient': { LinearGradient: 'Gradient' },
    'lucide-react-native': new Proxy({}, { get: (_, key) => String(key) }),
    '@react-navigation/native': { useFocusEffect: cb => React.useEffect(cb, [cb]) },
    '../context/AuthContext': { useAuth: () => account },
    '../components/BadgeCrest': { BadgeCrest: 'Crest', BadgeExplanation: 'Explanation' },
    '../components/ProfilePresentation': { ProfileSheet: 'Sheet' },
    '../services/supabase': { supabase },
    '../services/customization': { setEquippedStyle: async (...args) => {
      writes.push(args);
      if (options.failWrite) throw Error('rejected');
      for (const row of options.owned) row.equipped = args[2] === 'equip' && row.badge_id === args[1];
    } },
  };
  const m = { exports: {} };
  new Function('module', 'exports', 'require', code)(m, m.exports, id => modules[id] ?? require(id));
  const component = () => React.createElement(m.exports.BadgesScreen, { navigation: { goBack() {} } });
  let tree;
  return {
    writes, alerts, account,
    get root() { return tree.root; },
    async open() { await act(async () => { tree = create(component()); }); },
    async update() { await act(async () => tree.update(component())); },
    async close() { await act(async () => tree.unmount()); },
  };
}
const text = node => typeof node === 'string' ? node : (node.children || []).map(text).join('');
const button = (node, label) => node.findAllByType('Button').find(b => b.props.accessibilityLabel === label || text(b) === label);
const tap = async (node, label) => act(async () => button(node, label).props.onPress());

test('gallery preserves phone insets and sorts milestones numerically across the 100 boundary', async () => {
  const app = mount({ owned: [badge('Host10'), badge('Host20'), badge('Host100'), badge('retired')] });
  await app.open();
  try {
    assert.match(text(app.root), /^Badges3 earned/);
    const outer = app.root.findAllByType('View')[0];
    assert.equal(outer.props.style[1].paddingTop, 28);
    assert.equal(outer.props.style[1].paddingBottom, 42);
    const rows = app.root.findByProps({ testID: 'badge-group-host' }).findAllByType('Button');
    assert.deepEqual(rows.map(b => b.props.accessibilityLabel), [10, 20, 100].map(n => 'Preview Host Level ' + n));
    assert.equal(rows[0].parent.props.style.width, 100 / 3 + '%');
    const scroll = app.root.findByType('Scroll');
    assert.ok(!scroll.findAllByProps({ accessibilityLabel: 'Go back' }).length);
    assert.equal(app.writes.length, 0);
  } finally { await app.close(); }
});

test('only an owned badge can be equipped from its sheet and confirmed equipment moves the feature', async () => {
  const app = mount({ owned: [badge('Host10'), badge('Gifter10', true)] });
  await app.open();
  try {
    assert.ok(button(app.root, 'Unequip Gifter Level 10'));
    await tap(app.root, 'Preview Host Level 10');
    const sheet = app.root.findByType('Sheet');
    assert.equal(sheet.findByType('Crest').props.reveal, true);
    assert.equal(app.writes.length, 0);
    await tap(sheet, 'Equip Host Level 10');
    assert.deepEqual(app.writes, [['badge', 'Host10', 'equip']]);
    assert.ok(button(app.root, 'Unequip Host Level 10'));
    assert.equal(button(app.root, 'Unequip Gifter Level 10'), undefined);
    await act(async () => sheet.props.onClose());
    assert.match(text(app.root), /On your profileHost Level 10/);
  } finally { await app.close(); }
});

test('a level in account data never grants a missing badge and only real levels produce progress', async () => {
  const app = mount({ width: 320, scale: 1.8 });
  await app.open();
  try {
    assert.equal(button(app.root, 'Preview Host Level 10').parent.props.style.width, '50%');
    await tap(app.root, 'Preview Host Level 10');
    const sheet = () => app.root.findByType('Sheet');
    assert.equal(button(sheet(), 'Equip Host Level 10'), undefined);
    assert.match(text(sheet()), /hasn’t been awarded/);
    await act(async () => sheet().props.onClose());
    await tap(app.root, 'Preview Host Level 20');
    assert.deepEqual(sheet().findByProps({ accessibilityRole: 'progressbar' }).props.accessibilityValue, { min: 0, now: 12, max: 20 });
    await act(async () => sheet().props.onClose());
    await tap(app.root, 'Preview Gifter Level 10');
    assert.equal(sheet().findAllByProps({ accessibilityRole: 'progressbar' }).length, 0);
    assert.equal(app.writes.length, 0);
  } finally { await app.close(); }
});

test('unverified account cannot feature stale verification, while a legacy hosting reward remains usable', async () => {
  const app = mount({ owned: [badge('check', true), badge('host')] });
  await app.open();
  try {
    assert.equal(button(app.root, 'Unequip Verified'), undefined);
    assert.ok(button(app.root, 'Equip Rising Host'));
    await tap(app.root, 'All achievements');
    await tap(app.root, 'Preview Verified');
    assert.equal(button(app.root, 'Equip Verified'), undefined);
    assert.equal(app.writes.length, 0);
  } finally { await app.close(); }
});

test('load, retry, server rejection and account change preserve the last confirmed state only', async () => {
  let resume;
  const options = { gate: new Promise(r => { resume = r; }), error: Error('offline'), owned: [badge('Host10')], failWrite: true };
  const app = mount(options);
  await app.open();
  try {
    assert.equal(app.root.findAllByType('Spinner').length, 1);
    assert.doesNotMatch(text(app.root), /0 earned|appear here|no badges/i);
    await act(async () => resume());
    assert.ok(button(app.root, 'Retry badges'));
    options.error = null;
    await tap(app.root, 'Retry badges');
    await tap(app.root, 'Preview Host Level 10');
    await tap(app.root.findByType('Sheet'), 'Equip Host Level 10');
    assert.equal(app.alerts.length, 1);
    assert.equal(button(app.root, 'Unequip Host Level 10'), undefined);
    app.account.profile = { id: 'b' };
    options.owned = [];
    await app.update();
    assert.equal(app.root.findAllByType('Sheet').length, 0);
    assert.equal(button(app.root, 'Equip Host Level 10'), undefined);
  } finally { await app.close(); }
});
