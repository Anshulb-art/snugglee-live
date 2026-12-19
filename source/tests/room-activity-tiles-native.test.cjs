const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), ts = require('typescript');
const React = require('react'), { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
function load(file, mocks, timer = () => 1, clear = () => {}) {
  mocks['./RoomTone'] = require('./room-tone-harness.cjs');
  const mod = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  new Function('module', 'exports', 'require', 'setInterval', 'clearInterval', source)(mod, mod.exports, id => {
    if (Object.hasOwn(mocks, id)) return mocks[id];
    if (id.endsWith('.jpg') || id.endsWith('.png')) return id;
    if (id.endsWith('/VoiceIcons')) return new Proxy({}, {get: (_,name) => String(name)});
    return require(id);
  }, timer, clear);
  return mod.exports;
}
const flat = style => Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : style || {};

test('all six vector shortcuts only open the selected activity', async () => {
  const calls = [], rn = { View: 'View', Text: 'Text', Pressable: 'Button', Image: 'Image', ScrollView: 'Scroll', StyleSheet: { create: x => x } };
  const { RoomActivityTiles } = load('src/room/RoomActivityTiles.tsx', { 'react-native': rn, 'lucide-react-native': new Proxy({}, { get: (_, key) => String(key) }) });
  let tree;
  try {
    await act(() => { tree = create(React.createElement(RoomActivityTiles, { enabled: true, onActivity: key => calls.push(key) })); });
    assert.equal(calls.length, 0);
    const rail = tree.root.findByType('Scroll'); assert.equal(rail.props.horizontal, true);
    assert.equal(flat(rail.props.style).flexShrink, 0);
    const buttons = tree.root.findAllByType('Button'); assert.equal(buttons.length, 6);
    assert.equal(buttons[2].props.accessibilityLabel,'Open Lucky Draw');
    assert.equal(buttons[4].props.accessibilityLabel,'Open Truth or Dare');
    for (const button of buttons) {
      const target = flat(button.props.style({ pressed: false }));
      assert.ok(target.minWidth >= 44 && target.minHeight >= 44);
      const [chip,glyph]=button.findAllByType('View').map(v=>flat(v.props.style));
      assert.equal(chip.flexDirection,'column'); assert.equal(glyph.height,glyph.width); assert.equal(glyph.width,34);
      await act(() => button.props.onPress());
    }
    assert.deepEqual(calls, ['games', 'pk', 'lucky', 'dice', 'truth', 'ludo']);
    assert.equal(tree.root.findAllByType('Image').length, 0);
    for (const [i, title] of ['Gamepad2','Swords','Gift','Dice','MessagesSquare','Ludo'].entries()) {
      assert.equal(buttons[i].findByType(title).props.size,20);
    }
    await act(() => tree.update(React.createElement(RoomActivityTiles, { enabled: false, onActivity: key => calls.push(key) })));
    for (const button of tree.root.findAllByType('Button')) {
      assert.equal(button.props.disabled, true); assert.equal(button.props.accessibilityState.disabled, true);
      await act(() => button.props.onPress());
    }
    assert.equal(calls.length, 6, 'disabled callbacks do not queue a later opening');
  } finally { await act(() => tree?.unmount()); }
});

function partyRuntime({ foreground = true, get } = {}) {
  const calls = [], listeners = new Set(), timers = new Set();
  let userId = 'host';
  const state = { currentState: foreground ? 'active' : 'background', addEventListener: (_, fn) => { listeners.add(fn); return { remove: () => listeners.delete(fn) }; } };
  const mocks = {
    'react-native': { AppState: state, ActivityIndicator: 'Spinner', Modal: 'Modal', Pressable: 'Button', ScrollView: 'Scroll', Text: 'Text', View: 'View', StyleSheet: { create: x => x } },
    'expo-linear-gradient': { LinearGradient: 'Gradient' },
    'lucide-react-native': new Proxy({}, { get: (_, key) => String(key) }),
    '../context/AuthContext': { useAuth: () => ({ session: userId ? { user: { id: userId } } : null }) },
    '../room/LiveRoomProvider': { useRoomVoice: () => ({ joined: true, listening: true }) },
    '../gaming/BoardGameHub': { BoardGameHub: 'GameHub' },
    '../gaming/useGameMusic': { useGameMusic: () => ({ ready: true, enabled: false, toggle() {}, error: '' }) },
    '../services/supabase': { supabase: { rpc: async (_, args) => { calls.push(args); return get ? get(args, calls.length) : { data: null, error: null }; } } },
  };
  const { RoomGamePanel } = load('src/components/RoomGamePanel.tsx', mocks, fn => { timers.add(fn); return fn; }, fn => timers.delete(fn));
  let tree;
  const element = () => React.createElement(RoomGamePanel, { roomId: 'room', canManage: true, visible: true, initialPartyGame: 'truth', onClose() {} });
  return {
    calls, timers,
    get tree() { return tree; },
    async mount() { await act(async () => { tree = create(element()); }); },
    async user(next) { await act(async () => { userId = next; tree.update(element()); }); },
    async state(next) { await act(async () => { state.currentState = next; for (const fn of listeners) fn(next); }); },
    async tick() { await act(async () => { for (const fn of [...timers]) fn(); }); },
    async unmount() { await act(() => tree?.unmount()); assert.equal(timers.size, 0); assert.equal(listeners.size, 0); },
  };
}

test('Truth or Dare opens its real host selection without automatically creating or charging a game', async () => {
  const r = partyRuntime();
  try {
    await r.mount();
    assert.equal(r.tree.root.findAllByType('GameHub').length, 0);
    assert.deepEqual(r.calls.map(x => x.p_action), ['get']);
    const cards = r.tree.root.findAllByType('Button').filter(button => button.findAllByType('Text').some(text => text.props.children === 'START'));
    assert.equal(cards.length, 1);
    assert.ok(cards[0].findAllByType('Text').some(text => text.props.children === 'Truth or Dare'));
    await act(async () => cards[0].props.onPress());
    assert.deepEqual(r.calls.map(x => x.p_action), ['get', 'create']);
    assert.equal(r.calls[1].p_payload.game, 'truth');
  } finally { await r.unmount(); }
});

test('party reads stop in the background and resume once without concurrent or stale snapshots', async () => {
  let resolveFirst;
  const r = partyRuntime({ get: (_, n) => n === 1 ? new Promise(resolve => { resolveFirst = resolve; }) : Promise.resolve({ data: null, error: null }) });
  try {
    await r.mount(); assert.equal(r.calls.length, 1);
    await r.tick(); await r.tick(); assert.equal(r.calls.length, 1, 'one read is pending');
    await r.state('background'); await r.tick(); assert.equal(r.calls.length, 1); assert.equal(r.timers.size, 0);
    await act(async () => resolveFirst({ data: { id: 'stale', status: 'lobby', game_key: 'truth', version: 1, state: { players: [] } }, error: null }));
    assert.ok(!r.tree.root.findAllByType('Text').some(x => x.props.children === 'LOBBY'), 'background result is discarded');
    await r.state('active'); assert.equal(r.calls.length, 2); assert.equal(r.timers.size, 1);
    await r.tick(); assert.equal(r.calls.length, 3);
  } finally { await r.unmount(); }
});

test('opening direct Truth or Dare while backgrounded makes no request until foreground', async () => {
  const r = partyRuntime({ foreground: false });
  try {
    await r.mount(); assert.equal(r.calls.length, 0); assert.equal(r.timers.size, 0);
    await r.state('active'); assert.equal(r.calls.length, 1);
  } finally { await r.unmount(); }
});

test('party account changes discard the old pending snapshot and sign-out stops reads safely', async () => {
  let resolveFirst;
  const r = partyRuntime({ get: (_, n) => n === 1 ? new Promise(resolve => { resolveFirst = resolve; }) : Promise.resolve({ data: null, error: null }) });
  try {
    await r.mount(); assert.equal(r.calls.length, 1);
    await r.user('different-user'); assert.equal(r.calls.length, 1, 'the old pending read must finish before one catch-up starts');
    await act(async () => resolveFirst({ data: { id: 'old-account-table', status: 'lobby', game_key: 'truth', version: 1, state: { players: [{ id: 'host', name: 'Old account only' }] } }, error: null }));
    assert.equal(r.calls.length, 2);
    assert.ok(!r.tree.root.findAllByType('Text').some(x => x.props.children === 'Old account only'));
    await r.user(null); await r.tick(); assert.equal(r.calls.length, 2); assert.equal(r.timers.size, 0);
  } finally { await r.unmount(); }
});

test('folding the activity row keeps all six activities available without launching one', async () => {
  const calls = [], rn = { View: 'View', Text: 'Text', Pressable: 'Button', ScrollView: 'Scroll', StyleSheet: { create: x => x } };
  const { RoomActivityTiles } = load('src/room/RoomActivityTiles.tsx', { 'react-native': rn });
  let tree;
  await act(() => { tree = create(React.createElement(RoomActivityTiles, { enabled: true, foldable: true, onActivity: k => calls.push(k) })); });
  const button = label => tree.root.findByProps({accessibilityLabel: label});
  await act(() => button('Show room activities').props.onPress());
  assert.equal(tree.root.findAllByType('Button').length, 7);
  await act(() => button('Open PK').props.onPress());
  await act(() => button('Hide room activities').props.onPress());
  assert.equal(tree.root.findAllByType('Button').length, 2);
  assert.deepEqual(calls, ['pk']);
  await act(() => button('Play games together').props.onPress());
  assert.deepEqual(calls, ['pk','games']);
  await act(() => tree.unmount());
});

test('the themed shortcut matches the scene and keeps host editing separate from play', async () => {
  const calls = [];
  const rn = {Image:'Image', View:'View', Text:'Text', Pressable:'Button', ScrollView:'Scroll', StyleSheet:{create:x=>x}};
  const { RoomActivityTiles } = load('src/room/RoomActivityTiles.tsx', { 'react-native': rn });
  const { RoomToneProvider, getRoomTone } = require('./room-tone-harness.cjs');
  for(const key of ['pavilion','peachfm','slipstream']) {
    let tree;
    const el = React.createElement(RoomToneProvider,{value:getRoomTone(key)},React.createElement(RoomActivityTiles,{
      enabled:true, foldable:true, onScene:()=>calls.push('scene'),onActivity:k=>calls.push(k),
    }));
    try {
      await act(async()=>{tree=create(el);});
      assert.ok(tree.root.findAllByType('Image').find(n=>n.props.source).props.source.endsWith(key+'-games.png'));
      await act(async()=>tree.root.findByProps({accessibilityLabel:'Change room background'}).props.onPress());
      await act(async()=>tree.root.findByProps({accessibilityLabel:'Play games together'}).props.onPress());
    } finally { await act(async()=>tree.unmount()); }
  }
  assert.deepEqual(calls,['scene','games','scene','games','scene','games']);
});
