const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function load(file, requireModule) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  new Function('require', 'exports', code)(requireModule, exports);
  return exports;
}

function fixture(execute, initialUid = 'viewer') {
  let uid = initialUid;
  const calls = [], navigations = [];
  const supabase = { from(table) {
    const query = { table, filters: {}, limit: null, order: null, ids: null, columns: '' };
    const builder = {
      select(columns) { query.columns = columns; return builder; },
      eq(field, value) { query.filters[field] = value; return builder; },
      order(field, options) { query.order = { field, ...options }; return builder; },
      limit(count) { query.limit = count; return builder; },
      in(field, ids) { query.ids = ids; return builder; },
      maybeSingle() { return builder; },
      then(yes, no) { calls.push(query); return Promise.resolve().then(() => execute(query)).then(yes, no); },
    };
    return builder;
  } };
  function FlatList({ data, ListHeaderComponent, ListEmptyComponent, renderItem, ...props }) {
    return React.createElement('List', { ...props, data }, ListHeaderComponent, data.length ? data.map((item, index) => React.createElement(React.Fragment, { key: item.sender_id }, renderItem({ item, index }))) : ListEmptyComponent);
  }
  const { TopGiftersScreen } = load('src/screens/TopGiftersScreen.tsx', id => {
    if (id === 'react' || id === 'react/jsx-runtime') return require(id);
    if (id === 'react-native') return { ActivityIndicator: 'Spinner', FlatList, Pressable: 'Button', RefreshControl: 'Refresh', Text: 'Text', View: 'View', StyleSheet: { create: x => x, hairlineWidth: 1 } };
    if (id === '@react-navigation/native') return { useFocusEffect: callback => React.useEffect(callback, [callback]) };
    if (id === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) };
    if (id.endsWith('/AuthContext')) return { useAuth: () => ({ profile: uid ? { id: uid } : null }) };
    if (id.endsWith('/supabase')) return { supabase };
    if (id.endsWith('/ProfilePresentation')) return { profilePalette: {} };
    return new Proxy({}, { get: (_, key) => String(key) });
  });
  const props = (userId) => ({ route: { params: userId ? { userId } : undefined }, navigation: { goBack() {}, navigate: (...args) => navigations.push(args) } });
  return { Screen: TopGiftersScreen, props, calls, navigations, setUid: value => { uid = value; } };
}
const allText = root => root.findAllByType('Text').map(node => node.children.filter(x => typeof x === 'string').join('')).join('|');
async function mount(f, userId) {
  let tree;
  await act(async () => { tree = create(React.createElement(f.Screen, f.props(userId))); for (let i = 0; i < 20; i++) await Promise.resolve(); });
  return tree;
}

function rankingData(query) {
  if (query.table === 'profiles' && !query.ids) return { data: { id: query.filters.id }, error: null };
  if (query.table === 'gift_supporter_totals') {
    let rows = Array.from({ length: 55 }, (_, index) => ({ sender_id: `sender-${index}`, gifts_count: 55 - index, total_coin_value: (55 - index) * 100 }));
    if (query.limit != null) rows = rows.slice(0, query.limit);
    return { data: rows, error: null };
  }
  return { data: (query.ids ?? []).filter(id => id !== 'sender-1').map(id => ({ id, display_name: id, username: id, avatar_url: null, verified: false, role: 'user' })), error: null };
}

test('public leaderboard loads at most 50 ranked gifters, omits inaccessible profiles and opens the selected member', async () => {
  const f = fixture(rankingData), tree = await mount(f, 'public-recipient');
  const totals = f.calls.find(query => query.table === 'gift_supporter_totals');
  assert.equal(totals.filters.recipient_id, 'public-recipient');
  assert.equal(totals.limit, 50);
  assert.deepEqual(totals.order, { field: 'total_coin_value', ascending: false });
  const rows = tree.root.findByType('List').props.data;
  assert.equal(rows.length, 49);
  assert.equal(rows[0].sender_id, 'sender-0');
  assert.equal(rows.at(-1).sender_id, 'sender-49');
  assert.doesNotMatch(allText(tree.root), /sender-50|sender-1\|/);
  await act(async () => tree.root.findAllByProps({ accessibilityLabel: 'View sender-49 profile' })[0].props.onPress());
  assert.deepEqual(f.navigations[0], ['MemberProfile', { userId: 'sender-49' }]);
  await act(async () => tree.unmount());
});

test('own leaderboard defaults to the signed-in recipient and an unavailable public profile never queries totals', async () => {
  const own = fixture(rankingData), ownTree = await mount(own);
  assert.equal(own.calls.find(query => query.table === 'gift_supporter_totals').filters.recipient_id, 'viewer');
  await act(async () => ownTree.unmount());
  const blocked = fixture(() => ({ data: null, error: null })), blockedTree = await mount(blocked, 'blocked');
  assert.equal(blocked.calls.some(query => query.table === 'gift_supporter_totals'), false);
  assert.match(allText(blockedTree.root), /Gifters couldn’t load/);
  assert.equal(blockedTree.root.findByType('List').props.data.length, 0);
  await act(async () => blockedTree.unmount());
});

test('late former-recipient and former-account responses cannot replace the current leaderboard', async () => {
  let resolveOld;
  const held = new Promise(resolve => { resolveOld = resolve; });
  const f = fixture(query => query.table === 'gift_supporter_totals' && query.filters.recipient_id === 'old' ? held : rankingData(query));
  const tree = await mount(f, 'old');
  await act(async () => { tree.update(React.createElement(f.Screen, f.props('new'))); for (let i = 0; i < 20; i++) await Promise.resolve(); });
  assert.equal(tree.root.findByType('List').props.data.length, 49);
  await act(async () => { resolveOld({ data: [{ sender_id: 'former-private-sender', gifts_count: 1, total_coin_value: 999999 }], error: null }); for (let i = 0; i < 20; i++) await Promise.resolve(); });
  assert.doesNotMatch(allText(tree.root), /former-private-sender/);
  await act(async () => { f.setUid(null); tree.update(React.createElement(f.Screen, f.props('new'))); });
  assert.equal(tree.root.findByType('List').props.data.length, 0);
  await act(async () => tree.unmount());
});

test('a failed leaderboard request has a real retry and does not display cached rows as success', async () => {
  let fail = true;
  const f = fixture(query => query.table === 'gift_supporter_totals' && fail ? { data: null, error: new Error('offline') } : rankingData(query));
  const tree = await mount(f, 'public-recipient');
  assert.match(allText(tree.root), /Gifters couldn’t load/);
  fail = false;
  const retry = tree.root.findAllByType('Button').find(node => node.findAllByType('Text').some(text => text.children.includes('Gifters couldn’t load')));
  await act(async () => { retry.props.onPress(); for (let i = 0; i < 20; i++) await Promise.resolve(); });
  assert.equal(tree.root.findByType('List').props.data.length, 49);
  await act(async () => tree.unmount());
});

test('artwork-only frame preview renders the frame with an empty opening and never renders a fallback avatar', async () => {
  const { CosmeticPreview } = load('src/components/CosmeticPreview.tsx', id => {
    if (id === 'react' || id === 'react/jsx-runtime') return require(id);
    if (id === 'react-native') return { View: 'View', Text: 'Text', Pressable: 'Button', Image: 'Image', StyleSheet: { create: x => x } };
    if (id === './AvatarFrame') return { resolveFrameVariant: () => 'amethyst', AnimatedSeatFrame: ({ children, ...props }) => React.createElement('Frame', props, children) };
    if (id === './Avatar') return { Avatar: 'Avatar' };
    if (id === './SovereignArtwork') return { SovereignCrest: 'Crest', sovereign: {} };
    return new Proxy({}, { get: (_, key) => String(key) });
  });
  let tree;
  await act(async () => { tree = create(React.createElement(CosmeticPreview, { item: { sku: 'amethyst', name: 'Amethyst', type: 'frame' }, uri: 'private-member.jpg', name: 'Member', artworkOnly: true, thumbnail: true })); });
  assert.equal(tree.root.findAllByType('Frame').length, 1);
  assert.equal(tree.root.findAllByType('Avatar').length, 0);
  await act(async () => tree.update(React.createElement(CosmeticPreview, { item: { sku: 'amethyst', name: 'Amethyst', type: 'frame' }, uri: 'member.jpg' })));
  assert.equal(tree.root.findByType('Avatar').props.uri, 'member.jpg');
  await act(async () => tree.unmount());
});
