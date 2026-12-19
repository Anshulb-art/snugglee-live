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
  if (file === 'src/room/RoomChat.tsx') mocks['./useChatLevels'] = load('src/room/useChatLevels.ts', mocks);
  mocks['./RoomTone'] = require('./room-tone-harness.cjs');
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('module', 'exports', 'require', code)(mod, mod.exports, id =>
    id.startsWith('../../assets/room-controls/') ? id : mocks[id.endsWith('/VoiceIcons') ? 'lucide-react-native' : id] ?? require(id));
  return mod.exports;
}
function runtime() {
  const calls = [], alerts = [];
  const snap = { room: { id: 'room', name: 'Evening lounge', created_by: 'host' }, members: [{ user_id: 'viewer', seat_number: null }], requests: [], settings: {}, me: { canPublish: true, moderationMuted: false, micRestricted: false } };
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

for (const seat of [1, 2]) test('visible self mic action follows local voice and permissions on seat ' + seat, async () => {
  const r = runtime(), id = 'viewer';
  r.snap.room.created_by = seat === 1 ? id : 'host';
  r.snap.members[0].seat_number = seat;
  r.snap.members[0].room_role = seat === 1 ? 'host' : 'speaker';
  r.mocks['../context/AuthContext'].useAuth = () => ({ session: { user: { id } } });
  r.voice.muted = true;
  r.voice.isPublisher = false;
  r.voice.toggleMute = async muted => { r.calls.push(muted); r.voice.muted = muted; };
  let tree;
  const draw = async (expanded = false) => {
    const element = React.createElement(r.RoomActionBar, { composer: React.createElement('TextInput'), expanded });
    await act(() => { if (tree) tree.update(element); else tree = create(element); });
  };
  const button = () => tree.root.findByProps({ testID: 'room-microphone' });
  const label = () => tree.root.findByProps({ testID: 'room-microphone-action' }).children.join('');
  await draw();
  assert.equal(label(), 'Unmute');
  await act(() => button().props.onPress());
  await draw(true);
  assert.equal(label(), 'Mute');
  assert.equal(button().props.accessibilityLabel, 'Mute my microphone');
  const staleMute = button().props.onPress;
  await act(() => staleMute());
  await draw();
  assert.equal(label(), 'Unmute');
  await act(() => staleMute());
  assert.deepEqual(r.calls, [false, true, true], 'a delayed Mute cannot open the mic');
  r.snap.me.canPublish = false;
  await draw();
  assert.equal(button().props.disabled, true);
  assert.equal(label(), 'Mic locked');
  await act(() => button().props.onPress());
  assert.equal(r.calls.length, 3);
  r.voice.muted = false;
  await draw();
  assert.equal(label(), 'Mute');
  assert.equal(button().props.disabled, false);
  await act(() => button().props.onPress());
  assert.equal(r.calls.at(-1), true);
  r.voice.joined = false;
  await draw();
  assert.equal(button().props.disabled, true);
  assert.equal(label(), 'Audio off');
  await act(() => tree.unmount());
});

test('the minimized player keeps the same working microphone for speakers and hides it for listeners', async () => {
  const r = runtime();
  r.live.active = { roomId:'room' };
  const { RoomMiniPlayer } = load('src/room/RoomMiniPlayer.tsx', {
    ...r.mocks, './RoomActionBar': r,
    '@react-navigation/native': {useNavigation: () => ({})},
    'react-native-safe-area-context': {useSafeAreaInsets: () => ({bottom: 10})}
  });
  let tree;
  await act(() => { tree = create(React.createElement(RoomMiniPlayer)); });
  assert.equal(tree.root.findAllByProps({testID:'room-microphone'}).length, 0);
  r.snap.members[0].seat_number = 1;
  await act(() => tree.update(React.createElement(RoomMiniPlayer)));
  await act(() => find(tree, 'Mute my microphone').props.onPress());
  assert.deepEqual(r.calls, ['toggle']);
  await act(() => tree.unmount());
});

test('the toolbar changes with all 29 scenes but keeps one legible mic action', async () => {
  const r = runtime();
  const { getRoomTone, RoomToneProvider, themes } = require('./room-tone-harness.cjs');
  const palettes = themes.ROOM_THEME_CHOICES.map(({key}) => getRoomTone(key));
  assert.equal(palettes.length, 29);
  assert.equal(new Set(palettes.map(p => p.panel + p.accent)).size, palettes.length);
  assert.equal(getRoomTone('lantern').key,'lantern');
  assert.equal(getRoomTone('skyloft', null, true).key,'quiet');
  assert.equal(getRoomTone('skyloft', 'https://photos.invalid/p.png').key,'photo');
  assert.equal(getRoomTone('library', 'https://photos.invalid/p.png').key,'photo');
  assert.equal(getRoomTone('coast', '/builtin-v1-library-1.png').key,'library');
  assert.equal(getRoomTone('arcade', null, true).key,'quiet');
  const luminance = hex => hex.slice(1).match(/../g).reduce((sum, pair, i) => {
    const n = parseInt(pair,16)/255;
    return sum + [0.2126,0.7152,0.0722][i]*(n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4);
  },0);
  let tree;
  for (const tone of [...palettes,getRoomTone('coast',null,true),getRoomTone('coast','photo')]) {
    const screen = React.createElement(RoomToneProvider, {value:tone}, React.createElement(r.RoomActionBar,{composer:React.createElement('TextInput')}));
    await act(() => { if (tree) tree.update(screen); else tree = create(screen); });
    const text = tree.root.findByProps({testID:'room-microphone-action'});
    assert.equal(text.children.join(''),'Ask to talk');
    assert.equal(text.props.style.color,tone.onAccent);
    const mic = find(tree,'Request microphone');
    assert.ok(mic.findByType('Hand'));
    if (!themes.roomLooks.some(look => look.scene === tone.key)) {
      assert.equal(tree.root.findAllByType('Image').length, 0);
      assert.ok(tree.root.findByType('Gamepad2'));
      if (tone.key !== 'quiet') assert.equal(tree.root.findByType('Gift').props.color, '#FFFFFF');
    }
    assert.equal(mic.findByType('LinearGradient').props.colors.at(-1),tone.accent);
    for(const light of [tone.accent,tone.light,tone.talk])
      assert.ok((luminance(light)+0.05)/(luminance(tone.onAccent)+0.05)>=4.5,tone.key);
    assert.ok((luminance(tone.muted)+0.05)/(luminance(tone.lift)+0.05)>=4.5,tone.key);
  }
  await act(() => tree.unmount());
});

test('room controls follow the host style independently of the background and keep the room photo', async () => {
  const { getRoomTone, RoomToneProvider, themes } = require('./room-tone-harness.cjs');
  const r = runtime();
  r.snap.room.cover_url = 'cover';
  r.snap.members[0].seat_number = 1;
  r.voice.muted = true;
  const { RoomHeader } = load('src/room/RoomHeader.tsx', r.mocks);
  const { ChatMessage } = load('src/room/RoomChat.tsx', {
    ...r.mocks, './RoomReactions': { pipStickerFor: () => null },
    '../services/supabase': {}, '../hooks/useRoomTranslation': {},
  });
  const panels = new Set(), bubbles = new Set();
  let tree;
  for (const { key, scene } of themes.roomLooks) {
    for (const quiet of [false, true]) {
      const tone = getRoomTone('library', 'a-custom-photo', quiet, key);
      const screen = React.createElement(RoomToneProvider, {value: tone},
        React.createElement(RoomHeader, { snapshot: r.snap }),
        React.createElement(ChatMessage, {
          host: true, message: { profiles: { display_name: 'Mira' }, body: 'Hello!' },
          onActions: () => r.calls.push('actions'),
        }),
        React.createElement(r.RoomActionBar, { composer: React.createElement('TextInput') }));
      await act(() => { if (tree) tree.update(screen); else tree = create(screen); });
      const toolbar = tree.root.findByProps({testID:'room-primary-toolbar'});
      const images = toolbar.findAllByType('Image').map(n => n.props.source);
      assert.equal(tree.root.findByType('RoomPhoto').props.uri, 'cover');
      assert.ok(find(tree, 'Unmute my microphone'));
      if (quiet) {
        assert.equal(tone.key, 'quiet');
        assert.equal(images.length, 0);
        assert.ok(toolbar.findByType("MicOff"));
        assert.ok(toolbar.findByType("Gamepad2"));
        assert.ok(toolbar.findByType("Gift"));
        continue;
      }
      assert.equal(tone.key, scene);
      assert.deepEqual(images, ['mic', 'games', 'gift'].map(name =>
        '../../assets/room-controls/' + scene + '-' + name + '.png'));
      for (const asset of images) assert.ok(fs.existsSync('src/room/' + asset), asset);
      assert.ok(toolbar.findByProps({testID: 'room-microphone-slash'}));
      for (const image of toolbar.findAllByType('Image')) assert.equal(image.props.accessible, false);
      assert.ok(find(tree, 'Send gift'));
      assert.ok(find(tree, 'Play games together'));
      panels.add(Object.assign({}, ...toolbar.props.style).backgroundColor);
      const bubble = find(tree, 'Mira. Hello!');
      bubbles.add(bubble.props.style.backgroundColor);
      bubble.props.onLongPress();
    }
  }
  assert.equal(panels.size, 3);
  assert.equal(bubbles.size, 3);
  assert.deepEqual(r.calls, ['actions', 'actions', 'actions']);
  await act(() => tree.unmount());
});

test('Peach FM microphone level follows the active local speaker and clears stale samples', async () => {
  const { getRoomTone, RoomToneProvider } = require('./room-tone-harness.cjs');
  const r = runtime();
  Object.assign(r.snap.members[0], {seat_number: 1, profiles: { public_id: 47 }});
  Object.assign(r.voice, {activeSpeakerUids: [47], speakerVolumes: {47: 125}});
  let tree;
  const draw = async () => {
    const screen = React.createElement(RoomToneProvider, {value: getRoomTone('coast', null, false, 'radio')},
      React.createElement(r.RoomMicrophone));
    await act(() => { if (tree) tree.update(screen); else tree = create(screen); });
  };
  const meter = () => tree.root.findAllByProps({testID:'peach-mic-meter'});
  await draw();
  const bars = () => meter()[0].children.map(b => b.props.style.backgroundColor);
  assert.equal(new Set(bars()).size, 2);
  assert.equal(tree.root.findAllByProps({testID:'room-microphone-slash'}).length, 0);
  assert.ok(find(tree, 'Mute my microphone'));
  r.voice.activeSpeakerUids = [133];
  await draw();
  assert.equal(new Set(bars()).size, 1);
  r.voice.activeSpeakerUids = [47];
  r.snap.seats = [{seat_number: 1, muted_by_host: true}];
  await draw();
  assert.equal(meter().length, 0);
  r.snap.seats = [];
  r.snap.settings.mute_all = true;
  await draw();
  assert.equal(meter().length, 0);
  r.snap.settings.mute_all = false;
  r.snap.members[0].mic_muted = true;
  await draw();
  assert.equal(meter().length, 0);
  r.voice.muted = true;
  await draw();
  assert.ok(tree.root.findByProps({testID:'room-microphone-slash'}));
  assert.ok(find(tree, 'Unmute my microphone'));
  await act(() => tree.unmount());
});
