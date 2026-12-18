const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
function load(file, mocks) {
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
  for (const value of [body, 'VIP 3', 'LV 24', 'Earlier question', 'Translated room conversation']) assert.ok(rendered.includes(value), value);
  const longPress = tree.root.findByType('Pressable');
  assert.ok(longPress.props.accessibilityLabel.includes(body), 'the accessible message includes the conversation');
  assert.ok(longPress.props.accessibilityLabel.includes('Translated room conversation'));
  assert.match(longPress.props.accessibilityHint, /Long press/);
  assert.ok(longPress.props.style.minHeight >= 44);
  await act(() => longPress.props.onLongPress());
  const links = tree.root.findAllByType('Text').filter(node => typeof node.props.onPress === 'function');
  await act(() => { for (const link of links) link.props.onPress(); });
  assert.deepEqual(calls, ['actions', 'profile', ['mention', 'mika'], ['mention', 'nori']]);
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
