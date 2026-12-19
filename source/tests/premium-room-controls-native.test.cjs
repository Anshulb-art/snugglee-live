const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
function load(file, mocks) {
  mocks['../components/PremiumArt'] = { BadgeArtwork: 'BadgeArtwork' };
  mocks['./useRoomBubbles'] = { useRoomBubbles: () => new Map() };
  mocks['../components/LevelBadge'] = { LevelBadge: 'LevelBadge' };
  mocks['../components/GifterMedal'] = require('./support/gifter-runtime.cjs')();
  if (file === 'src/room/RoomChat.tsx') mocks['./useChatLevels'] = load('src/room/useChatLevels.ts', mocks);
  mocks['./RoomTone'] = require('./room-tone-harness.cjs');
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function('module', 'exports', 'require', code)(module, module.exports, id => mocks[id.endsWith('/VoiceIcons') ? 'lucide-react-native' : id] ?? require(id));
  return module.exports;
}
const content = node => node == null ? '' : typeof node === 'string' ? node : Array.isArray(node) ? node.map(content).join('') : content(node.children);
function runtime() {
  const calls = [], snap = {
    room: { id: 'room' }, members: [{ user_id: 'viewer', seat_number: null }], requests: [], settings: {},
    me: { canPublish: true, moderationMuted: false, micRestricted: false },
  };
  const voice = { joined: true, muted: false, network: 'good', toggleMute: async () => calls.push('toggle') };
  const mocks = {
    "../components/Avatar": {Avatar:"Avatar"},
    "./RoomReactions": { ListenerReactions: () => null, ReactionPicker: () => null, pipStickerFor: () => null, RoomReactionsProvider: ({ children }) => children },
    'react-native': { View: 'View', Text: 'Text', Pressable: 'Pressable', TextInput: 'TextInput', Platform: { OS: 'android' }, FlatList: 'FlatList', Alert: { alert() {} } },
    'expo-linear-gradient': { LinearGradient: 'LinearGradient' },
    'lucide-react-native': new Proxy({}, { get: (_, name) => name }),
    '../context/AuthContext': { useAuth: () => ({ profile: { id: 'viewer' }, session: { user: { id: 'viewer' } } }) },
    '../services/mic': { controlRoomMic: async args => calls.push(args) },
    '../services/supabase': { supabase: {} },
    '../hooks/useRoomTranslation': {},
    './LiveRoomProvider': { useLiveRoom: () => ({ snapshot: snap, session: {}, refresh: async () => calls.push('refresh') }), useRoomVoice: () => voice },
    './RoomSurface': { roomStyles: { row: {} }, IconButton: 'IconButton' },
  };
  return { snap, voice, calls, ...load('src/room/RoomChat.tsx', mocks), ...load('src/room/RoomActionBar.tsx', mocks) };
}

test('the richer chat message keeps full body, badges, reply, translation and all member actions reachable', async () => {
  const r = runtime(), calls = []; let tree;
  const body = 'Welcome @mika and @nori 🌙 ' + 'Long room conversation '.repeat(30);
  const message = { id: 'message', body, profiles: { display_name: 'أميرة · Mika' } };
  await act(() => {
    tree = create(React.createElement(r.ChatMessage, {
      message, vip: 3, level: 24,
      reply: { id: 'reply', body: 'Earlier question', profiles: { display_name: 'Aria' } },
      translation: 'Translated room conversation',
      onProfile: () => calls.push('profile'), onActions: () => calls.push('actions'), onMention: name => calls.push(['mention', name]),
    }));
  });
  const rendered = content(tree.toJSON());
  for (const value of [body, 'VIP 3', 'Earlier question', 'Translated room conversation']) assert.ok(rendered.includes(value), value);
  assert.deepEqual(tree.root.findByType('LevelBadge').props, { track: 'USER', level: 24, compact: true });
  const longPress = tree.root.findByType('Pressable');
  assert.ok(longPress.props.accessibilityLabel.includes(body), 'the accessible message includes the conversation');
  assert.ok(longPress.props.accessibilityLabel.includes('Translated room conversation'));
  assert.match(longPress.props.accessibilityHint, /Long press/);
  assert.ok(longPress.props.style.minHeight >= 44);
  assert.equal(longPress.props.accessibilityRole, 'button');
  assert.match(longPress.props.accessibilityHint, /User level 24.*Open member profile/);
  const portrait = tree.root.findByType('Avatar');
  assert.equal(portrait.parent.parent, longPress);
  await act(() => { longPress.props.onPress(); });
  await act(() => longPress.props.onLongPress());
  await act(() => longPress.props.onAccessibilityAction({nativeEvent:{actionName:'messageOptions'}}));
  const links = tree.root.findAllByType('Text').filter(node => typeof node.props.onPress === 'function');
  await act(() => { for (const link of links) link.props.onPress(); });
  assert.deepEqual(calls, ['profile', 'actions', 'actions', 'profile', ['mention', 'mika'], ['mention', 'nori']]);
  await act(() => tree.unmount());
});

test('the premium microphone control distinguishes listening, requested, muted, active and disconnected states truthfully', async () => {
  const r = runtime(); let tree;
  const render = async () => act(() => {
    const element = React.createElement(r.RoomActionBar, { onGift() {}, onGames() {}, onMore() {} });
    if (tree) tree.update(element); else tree = create(element);
  });
  const mic = () => tree.root.findAllByType('Pressable')[0];
  const caption = () => mic().findAllByType('Text').map(node => content(node.children)).join('');
  await render();
  assert.equal(mic().props.accessibilityLabel, 'Request microphone'); assert.match(caption(), /Join mic/);
  r.snap.requests = [{ user_id: 'viewer' }]; await render();
  assert.equal(mic().props.accessibilityLabel, 'Cancel mic request'); assert.match(caption(), /Requested/);
  r.snap.members[0].seat_number = 2; await render();
  assert.equal(mic().props.accessibilityLabel, 'Mute my microphone'); assert.match(caption(), /Mic on/);
  r.voice.muted = true; await render();
  assert.equal(mic().props.accessibilityLabel, 'Unmute my microphone'); assert.match(caption(), /Muted/);
  r.snap.me.moderationMuted = true; await render();
  assert.equal(mic().props.accessibilityLabel, 'Microphone muted by the host'); assert.match(caption(), /Host muted/);
  assert.equal(mic().props.disabled, true);
  r.snap.me.moderationMuted = false; r.voice.muted = false; r.voice.joined = false; await render();
  assert.match(caption(), /Audio off/); assert.doesNotMatch(caption(), /Mic on/);
  for (const control of tree.root.findAllByType('Pressable')) {
    const style = control.props.style({ pressed: false });
    assert.ok(style.minWidth >= 44 && style.minHeight >= 44);
  }
  await act(() => tree.unmount());
});

test('room authority and the Royal Glass style are independent of VIP and level', async () => {
  const r = runtime();
  let tree;
  const show = async (props) => act(() => {
    const message = { id: 'm', body: 'Hello @mira', profiles: { display_name: 'Nina' } };
    const next = React.createElement(r.ChatMessage, { message, vip: 7, level: 29, hostLevel: 11, gifterLevel: 32, ...props });
    if (tree) tree.update(next); else tree = create(next);
  });
  const button = () => tree.root.findByType('Pressable').props;
  await show({roomAdmin: true, glass: true});
  assert.match(content(tree.toJSON()), /Room adminVIP 7/);
  const badges = () => tree.root.findAllByType('LevelBadge').map(node => node.props);
  assert.deepEqual(badges(), [{track:'USER', level:29, compact:true}, {track:'GIFTER', level:32, compact:true, animateGifter:true}]);
  assert.match(button().accessibilityHint, /Room admin/);
  assert.equal(button().style.borderColor, '#D5A76F');
  await show({host: true, roomAdmin: true});
  assert.match(content(tree.toJSON()), /HostVIP 7/);
  assert.deepEqual(badges(), [{track:'USER', level:29, compact:true}, {track:'HOST', level:11, compact:true}]);
  assert.doesNotMatch(content(tree.toJSON()), /Room admin/);
  assert.notEqual(button().style.borderColor, '#D5A76F');
  await show({});
  assert.doesNotMatch(content(tree.toJSON()), /Host|Room admin/);
  assert.match(content(tree.toJSON()), /Hello @mira/);
  await show({level: 0, gifterLevel: 400});
  assert.deepEqual(badges(), []);
  await act(() => tree.unmount());
});

test('quiet mode preserves the room Gifter level without starting a chat animation', async () => {
  const { getRoomTone, RoomToneProvider } = require('./room-tone-harness.cjs');
  const { ChatMessage } = runtime();
  const message = { id: 'm', body: 'Hello', profiles: { display_name: 'Nina' } };
  let tree;
  await act(() => {
    tree = create(React.createElement(RoomToneProvider, { value: getRoomTone('skyloft', null, true) },
      React.createElement(ChatMessage, { message, gifterLevel: 42 })));
  });
  assert.deepEqual(tree.root.findByType('LevelBadge').props, {
    track: 'GIFTER', level: 42, compact: true, animateGifter: false,
  });
  await act(() => tree.unmount());
});

test('tapping an eligible Gifter chip inspects the level without replacing the profile action', async () => {
  const { ChatMessage } = runtime();
  const calls = [];
  const message = { id: 'm', body: 'Hello', profiles: { display_name: 'Nina' } };
  const chat = gifterLevel => React.createElement(ChatMessage, {
    message, gifterLevel, onProfile: () => calls.push('profile'), onInspect: level => calls.push(level),
  });
  let tree;
  await act(() => { tree = create(chat(42)); });
  const button = () => tree.root.findAllByType('Pressable');
  assert.equal(button().length, 2);
  assert.deepEqual(calls, []);
  let consumed = false;
  await act(() => button()[1].props.onPress({ stopPropagation() { consumed = true; } }));
  assert.equal(consumed, true);
  assert.deepEqual(calls, [42]);
  await act(() => button()[0].props.onPress());
  assert.deepEqual(calls, [42, 'profile']);
  await act(() => button()[0].props.onAccessibilityAction({ nativeEvent: { actionName: 'gifterBadge' } }));
  assert.deepEqual(calls, [42, 'profile', 42]);
  await act(() => tree.update(chat(8)));
  assert.equal(button().length, 1);
  await act(() => tree.unmount());
});
