const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
function load(file, mocks) {
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('module', 'exports', 'require', code)(mod, mod.exports, id => mocks[id.endsWith('/VoiceIcons') ? 'lucide-react-native' : id] ?? require(id));
  return mod.exports;
}
function runtime() {
  const calls = [], alerts = [];
  const snap = { room: { id: 'room', name: 'Evening lounge', created_by: 'host' }, members: [{ user_id: 'viewer', seat_number: null }], requests: [], settings: {}, me: { moderationMuted: false, micRestricted: false } };
  const voice = { joined: true, network: 'good', muted: false, toggleMute: async () => calls.push('toggle'), reconnect: () => calls.push('reconnect') };
  const live = { snapshot: snap, session: {}, refresh: async () => calls.push('refresh') };
  let command = async args => calls.push(args);
  const mocks = {
    'react-native': { Alert: { alert: (...args) => alerts.push(args) }, Pressable: 'Button', Text: 'Text', View: 'View', Image: 'Image', StyleSheet: { create: value => value, absoluteFill: { position: 'absolute' } } },
    'expo-linear-gradient': { LinearGradient: 'LinearGradient' },
    '../components/Avatar':{Avatar:'Avatar'},
    '../components/RoomPhoto': { RoomPhoto: 'RoomPhoto' },
    'lucide-react-native': new Proxy({}, { get: (_, name) => name }),
    '../context/AuthContext': { useAuth: () => ({ profile: { id: 'viewer' } }) },
    '../services/mic': { controlRoomMic: args => command(args) },
    './LiveRoomProvider': { useLiveRoom: () => live, useRoomVoice: () => voice },
    './RoomSurface': { ink: {}, roomStyles: { row: {} }, IconButton: 'IconButton' },
  };
  const actions = load('src/room/RoomActionBar.tsx', mocks);
  return { ...actions, calls, alerts, snap, voice, live, mocks, setCommand: fn => { command = fn; } };
}
const find = (tree, label) => tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel === label);
test('the four primary controls open gifts, games and more directly while mic requests preserve the server command', async () => {
  const r = runtime(); let tree;
  await act(async () => { tree = create(React.createElement(r.RoomActionBar, { onGift: () => r.calls.push('gift'), onGames: () => r.calls.push('games'), onMore: () => r.calls.push('more') })); });
  assert.equal(tree.root.findAllByType('Button').length, 4);
  await act(async () => { find(tree, 'Send gift').props.onPress(); find(tree, 'Play games together').props.onPress(); find(tree, 'More room controls').props.onPress(); });
  await act(async () => find(tree, 'Request microphone').props.onPress());
  assert.deepEqual(r.calls, ['gift', 'games', 'more', { roomId: 'room', action: 'request' }, 'refresh']);
  await act(() => tree.unmount());
});
test('an existing mic request can be cancelled even after the host disables new requests', async () => {
  const r = runtime(); r.snap.requests = [{ user_id: 'viewer' }]; r.snap.settings.allow_raise_hand = false; r.snap.me.micRestricted = true;
  let tree; await act(async () => { tree = create(React.createElement(r.RoomActionBar, { onGift() {}, onGames() {}, onMore() {} })); });
  const button = find(tree, 'Cancel mic request'); assert.equal(button.props.disabled, false);
  await act(async () => button.props.onPress()); assert.deepEqual(r.calls, [{ roomId: 'room', action: 'cancel' }, 'refresh']);
  await act(() => tree.unmount());
});
test('host restrictions prevent a new request or an unmute without hiding the existing mic state', async () => {
  for (const seated of [false, true]) {
    const r = runtime(); r.snap.members[0].seat_number = seated ? 2 : null; r.snap.me.micRestricted = true; r.voice.muted = true;
    let tree; await act(async () => { tree = create(React.createElement(r.RoomActionBar, { onGift() {}, onGames() {}, onMore() {} })); });
    const button = find(tree, seated ? 'Microphone muted by the host' : 'Request microphone');
    assert.equal(button.props.disabled, true); assert.equal(button.props.accessibilityState.disabled, true);
    await act(async () => button.props.onPress()); assert.deepEqual(r.calls, []);
    await act(() => tree.unmount());
  }
});
test('a seated member toggles audio and duplicate pending requests do not create a second server mutation', async () => {
  const r = runtime(); r.snap.members[0].seat_number = 2;
  let tree; await act(async () => { tree = create(React.createElement(r.RoomActionBar, { onGift() {}, onGames() {}, onMore() {} })); });
  await act(async () => find(tree, 'Mute my microphone').props.onPress()); assert.deepEqual(r.calls, ['toggle']);
  await act(() => tree.unmount());
  const p = runtime(); let finish;
  p.setCommand(args => { p.calls.push(args); return new Promise(resolve => { finish = resolve; }); });
  await act(async () => { tree = create(React.createElement(p.RoomActionBar, { onGift() {}, onGames() {}, onMore() {} })); });
  const button = find(tree, 'Request microphone');
  await act(async () => { button.props.onPress(); button.props.onPress(); });
  assert.equal(p.calls.length, 1); assert.equal(find(tree, 'Request microphone').props.disabled, true);
  await act(async () => finish()); assert.deepEqual(p.calls, [{ roomId: 'room', action: 'request' }, 'refresh']);
  await act(() => tree.unmount());
});
test('connection status stays quiet when healthy and warnings retain an explicit working retry', async () => {
  const r = runtime(); let tree;
  await act(async () => { tree = create(React.createElement(r.RoomConnectionIndicator)); }); assert.equal(tree.toJSON(), null);
  r.voice.network = 'connecting'; await act(async () => tree.update(React.createElement(r.RoomConnectionIndicator)));
  const button = tree.root.findByType('Button'); assert.match(button.props.accessibilityLabel, /Reconnecting/);
  await act(async () => button.props.onPress()); assert.equal(r.alerts[0][0], 'Room connection');
  r.alerts[0][2].find(action => action.text === 'Retry voice').onPress(); assert.deepEqual(r.calls, ['reconnect']);
  await act(() => tree.unmount());
});
test('the compact header retains every room navigation action and host context', async () => {
  const r = runtime(); r.snap.members.push({ user_id: 'host', profiles: { display_name: 'Ayrin' } });
  r.snap.room.cover_url = 'https://media.example/room-photo.png'; r.snap.room.category = 'Music';
  const { RoomHeader } = load('src/room/RoomHeader.tsx', r.mocks); let tree;
  await act(async () => { tree = create(React.createElement(RoomHeader, { snapshot: r.snap, onBack: () => r.calls.push('back'), onHost: () => r.calls.push('host'), onAudience: () => r.calls.push('audience'), onShare: () => r.calls.push('share'), onMore: () => r.calls.push('more') })); });
  const photo = tree.root.findByType('RoomPhoto');
  assert.equal(photo.props.uri, r.snap.room.cover_url); assert.equal(photo.props.category, 'Music');
  assert.equal(tree.root.findAllByType('Radio').length, 0, 'the room photo replaces the generic radio header icon');
  const host = tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel.includes('hosted by Ayrin')); assert.ok(host);
  await act(async () => { host.props.onPress(); find(tree, '2 people, open audience').props.onPress(); });
  await act(async () => { for (const button of tree.root.findAllByType('IconButton')) button.props.onPress(); });
  assert.deepEqual(r.calls, ['host', 'audience', 'back', 'share', 'more']);
  await act(() => tree.unmount());
});

test('room-disabled games and gifts cannot be opened from primary controls, and become available when enabled', async () => {
  const r = runtime(); r.snap.room.games_enabled = false; r.snap.room.gifts_enabled = false;
  const props = { onGift: () => r.calls.push('gift'), onGames: () => r.calls.push('games'), onMore() {} }; let tree;
  await act(async () => { tree = create(React.createElement(r.RoomActionBar, props)); });
  for (const label of ['Send gift', 'Play games together']) {
    const button = find(tree, label); assert.equal(button.props.disabled, true); assert.equal(button.props.accessibilityState.disabled, true);
    await act(async () => button.props.onPress());
  }
  assert.deepEqual(r.calls, []);
  r.snap.room.games_enabled = true; r.snap.room.gifts_enabled = true;
  await act(async () => tree.update(React.createElement(r.RoomActionBar, props)));
  for (const label of ['Send gift', 'Play games together']) {
    const button = find(tree, label); assert.equal(button.props.disabled, false);
    await act(async () => button.props.onPress());
  }
  assert.deepEqual(r.calls, ['gift', 'games']); await act(() => tree.unmount());
});

test('Audience shortcut previews up to two listeners, without repeating speakers or adding invented people',async()=>{
 const r=runtime();
 r.snap.members = [1,2,3,4].map(n=>({user_id:String(n),seat_number:n===1?1:null,profiles:{display_name:String(n),avatar_url:'photo-'+n}}));
 const {RoomHeader}=load('src/room/RoomHeader.tsx',r.mocks); let tree;
 await act(()=>{tree=create(React.createElement(RoomHeader,{snapshot:r.snap}));});
 const audience=find(tree,'4 people, open audience');
 assert.deepEqual(audience.findAllByType('Avatar').map(a=>a.props.uri),['photo-2','photo-3']);
 await act(()=>tree.unmount());
});
