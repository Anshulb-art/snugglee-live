const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
function load(file, mocks) {
  for (const control of ['games','gift','mic']) mocks['../../assets/room-controls/pavilion-'+control+'.png'] = 1;
  mocks['../components/PremiumArt'] = { BadgeArtwork: 'BadgeArtwork' };
  mocks['./useRoomBubbles'] = { useRoomBubbles: () => new Map() };
  mocks['../components/LevelBadge'] = { LevelBadge: 'LevelBadge' };
  if (file === 'src/room/RoomChat.tsx') mocks['./useChatLevels'] = load('src/room/useChatLevels.ts', mocks);
  mocks['./RoomTone'] = require('./room-tone-harness.cjs');
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('module', 'exports', 'require', 'setInterval', 'clearInterval', code)(mod, mod.exports, id => mocks[id.endsWith('/VoiceIcons') ? 'lucide-react-native' : id] ?? require(id), () => 1, () => {});
  return mod.exports;
}
function runtime({ role = 'listener', initialGame, resetBackground = false, dimensions = { width: 390, height: 844, fontScale: 1 }, keyboardState = { visible: false } } = {}) {
  const calls = [], alerts = [], heart = { mounts: 0, unmounts: 0 };
  const createdBackground = { preparing: false, error: '', retry: () => calls.push(['retry-background']) };
  let creationOptions;
  const effects = { quality: "high", roomMotion: true, entrances: true, gifts: true };
  const screen = {focused:true}, states = new Set();
  const room = 'room-a', uid = role === 'host' ? 'host' : 'viewer';
  const platformRole = ['owner', 'super_admin'].includes(role) ? role : 'user';
  const member = (id, roomRole, seat) => ({ user_id: id, room_role: roomRole, seat_number: seat, mic_muted: true, profiles: { display_name: id === 'host' ? 'Ayrin' : 'Member', public_id: id === 'host' ? 1001 : 10501 } });
  const snapshot = {
    room: { id: room, name: 'Evening lounge', room_id: 50005, created_by: 'host', games_enabled: true, gifts_enabled: true },
    members: [member('host', 'host', 1), ...(uid === 'host' ? [] : [member(uid, role === 'cohost' ? 'cohost' : 'listener', role === 'cohost' ? 2 : null)])],
    settings: { allow_raise_hand: true, allow_reactions: true }, me: {canPublish:role==="host"||role==="cohost"}, seats: [], requests: [], invites: [],
  };
  const auth = { session: { user: { id: uid } }, profile: { id: uid, role: platformRole, display_name: 'Member' }, wallet: { coins: 12, crystals: 8 }, refreshAccount: async () => calls.push(['refresh-account']) };
  const live = { snapshot, visible: true, active: { roomId: room }, session: { admitted: true, busy: false, visitId: 'visit-a' }, enter: args => calls.push(['enter', args]), setVisible: value => calls.push(['visible', value]), leave: () => calls.push(['leave']), refresh: async () => calls.push(['refresh']) };
  const db = {
    from() {
      const builder = new Proxy({}, { get(_, name) {
        if (name === 'then') return (resolve, reject) => Promise.resolve({ data: [], error: null }).then(resolve, reject);
        return () => builder;
      } }); return builder;
    },
    channel() { const builder = { on() { return builder; }, subscribe() { return builder; } }; return builder; }, removeChannel: async () => {},
  };
  const FlatList = React.forwardRef((props, ref) => { React.useImperativeHandle(ref, () => ({ scrollToEnd() {} })); return React.createElement('List', props); });
  const rn = { Image: 'Image', AppState: { currentState: 'active', addEventListener: (_,fn) => {states.add(fn);return { remove() { states.delete(fn); } };} }, ActivityIndicator: 'ActivityIndicator', Alert: { alert: (...args) => alerts.push(args) }, ImageBackground: 'Background', Keyboard: { dismiss: () => calls.push(['keyboard-dismiss']) }, KeyboardAvoidingView: 'KeyboardAvoidingView', Platform: { OS: 'android' }, Pressable: 'Button', ScrollView: 'Scroll', Text: 'Text', View: 'View', TextInput: 'Input', FlatList, useWindowDimensions: () => dimensions };
  const mocks = {
    "../components/Avatar": {Avatar:"Avatar"},
    "./RoomAmbience": { RoomAmbience: "RoomAmbience" },
    "../cosmetics/preferences": { useCosmeticPreferences: () => effects, useEffectQuality: () => effects.quality },
    "./RoomReactions": { ListenerReactions: () => null, ReactionPicker: () => null, pipStickerFor: () => null, RoomReactionsProvider: ({ children }) => children },
    'react-native': rn, 'expo-status-bar': { StatusBar: 'StatusBar' },
    '@react-navigation/native': { useIsFocused: () => screen.focused, useFocusEffect: fn => React.useEffect(fn, [fn]) },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    'lucide-react-native': new Proxy({}, { get: (_, name) => name }),
    'expo-linear-gradient': { LinearGradient: 'LinearGradient' },
    '../context/AuthContext': { useAuth: () => auth },
    '../components/RoomAccessPanel': { RoomAdmission: 'Admission', RoomAccessPanel: 'AccessPanel' },
    '../components/RoomShareSheet': { RoomShareSheet: 'ShareSheet' },
    '../components/RoomEditor': { RoomEditor: 'Editor' },
    '@react-native-async-storage/async-storage':{getItem:async()=>null,setItem:async(k,v)=>calls.push(['save-view',k,v])},
    '../components/LiveRoomBackdrop': { LiveRoomBackdrop: 'RoomBackdrop',getRoomStyle:()=> 'Palace' },
    '../components/RoomGamePanel': { RoomGamePanel: 'GamePanel' },
    '../components/RoomBlocks': { RoomBlocks: 'Blocks' },
    '../components/GiftTray': { GiftAnimation: 'GiftAnimation', GiftTray: 'GiftTray' },
    '../hooks/useRoomSocial': { useRoomSocial: (_room, _id, _admitted, play) => { screen.giftPlayback = play; return { total: 7, identities: {}, notices: [], giftEvents: [], rememberGift() {}, finishGift() {} }; } },
    '../hooks/useKeyboardVisible': { useKeyboardVisible: () => keyboardState.visible },
    '../hooks/useRoomTranslation': { useRoomTranslation: () => ({ text: () => '', translate: async () => {} }) },
    '../services/gifting': { sendRoomGift: async () => ({}) },
    '../services/mic': { controlRoomMic: async args => calls.push(['mic', args]) },
    '../services/roomModeration': require('../src/services/roomModeration'),
    '../services/supabase': { supabase: db }, './LiveRoomProvider': { useLiveRoom: () => live, useRoomVoice: () => ({ joined: true, muted: true, network: 'good', toggleMute: async () => calls.push(['toggle-mute']) }) },
    './api': { liveAction: async (...args) => calls.push(['live-action', ...args]) },
    './RoomSurface': { ink: {}, roomStyles: { row: {}, muted: {}, text: {}, title: {}, section: {} }, Action: 'Action', IconButton: 'IconButton', Sheet: ({ visible, children, ...props }) => visible ? React.createElement('Sheet', props, children) : null },
    './RoomActivityTiles': { RoomActivityTiles: 'ActivityTiles' }, './RoomActivityPanel': { RoomActivityPanel: 'ActivityPanel' }, './microphoneLabels': { microphoneLabel: (n, host=false) => host || n===1 ? 'Host microphone' : `Mic ${n-1}` },
    './RoomHeader': { RoomHeader: 'Header' }, './RoomStage': { MicSeatGrid: 'MicSeatGrid' },
    './RoomActionBar': { RoomActionBar: 'ActionBar', RoomConnectionIndicator: 'ConnectionIndicator' },
    './RoomReactionLayer': { RoomReactionLayer: function Reaction({ enabled, ...props }) { const [queued, setQueued] = React.useState(0); React.useEffect(() => { heart.mounts++; return () => { heart.unmounts++; }; }, []); return React.createElement('Hearts', { ...props, enabled, queued, onPress: origin => { if (enabled) { setQueued(value => value + 1); props.onBurst?.(1, origin); } } }); } },
    './RoomHeartOverlay': { RoomHeartOverlay: React.forwardRef((props, ref) => { React.useImperativeHandle(ref, () => ({ burst: (amount, origin) => calls.push(['heart-burst', amount, origin]), clear() {} }), []); return React.createElement('HeartOverlay', props); }) },
    '../services/memberDecorations': {
      useMemberDecorations: ids => {
        screen.decorationIds = ids;
        return { forUser: id => ids.includes(id) ? screen.styles?.[id] ?? [] : [] };
      },
    },
    '../components/MemberDecorationArt': { DecorationBorder: 'DecorationBorder' },
    '../components/TierEmblem': { membershipTitle:()=> 'VIP', membershipTone:()=> '#FFE899', TierEmblem:'TierEmblem' },
    './RoomEvents': { RoomJoinEvent: props => React.createElement('JoinEvent', props) },
    './useRoomVisitStart': { useRoomVisitStart: () => ({ startedAt: '2026-10-18T00:00:00Z', error: '' }) },
    './useCreatedRoomBackground': { useCreatedRoomBackground: options => { creationOptions = options; return createdBackground; } },
    './UserQuickProfile': { UserQuickProfile: 'QuickProfile' },
    './RoomPanels': { AudiencePanel: 'Audience', MicRequestPanel: 'MicRequests', RoomSettingsSheet: 'Settings', SeatPanel: 'SeatPanel', RoomMusicPanel: 'Music' },
    './ContributionPanel': { ContributionPanel: 'Supporters' },
    './ModerationSheet': { ModerationHistory: 'History' },
  };
  // Exercise the actual chat component too: it must render the persistent slot,
  // rather than a test double silently accepting an unused trailingControl prop.
  const tiles = load('src/room/RoomActivityTiles.tsx', {...mocks, 'react-native': {...rn, Image:'Image', StyleSheet:{create:x=>x}}});
  mocks['./RoomActivityTiles'] = {RoomActivityTiles: props => React.createElement('ActivityTiles', props, React.createElement(tiles.RoomActivityTiles, props))};
  mocks['./RoomActionBar'] = load('src/room/RoomActionBar.tsx', mocks);
  mocks['./RoomChat'] = load('src/room/RoomChat.tsx', mocks);
  mocks['./RoomPrivileges'] = load('src/room/RoomPrivileges.tsx', { ...mocks, 'react-native': { ...rn, Image:'Image', StyleSheet:{absoluteFill:{}} } });
  const { LiveRoomScreen } = load('src/room/LiveRoomScreen.tsx', mocks);
  const props = { route: { params: { roomId: room, ...(initialGame ? { game: initialGame } : {}), ...(resetBackground ? { resetBackground: true } : {}) } }, navigation: { canGoBack: () => true, goBack: () => calls.push(['back']), navigate: (...args) => calls.push(['navigate', ...args]), setParams: args => calls.push(['params', args]) } };
  let tree;
  return {
    snapshot, calls, alerts, heart, createdBackground, screen, states, effects,
    get creationOptions() { return creationOptions; },
    get tree() { return tree; },
    get actions() { return tree.root.findAllByType('Action').map(node => node.props.label); },
    action(label) { return tree.root.findAllByType('Action').find(node => node.props.label === label); },
    get bar() { return tree.root.findByType(mocks['./RoomActionBar'].RoomActionBar); },
    get game() { return tree.root.findByType('GamePanel'); },
    get hearts() { return tree.root.findByType('Hearts'); },
    async mount() { await act(async () => { tree = create(React.createElement(LiveRoomScreen, props)); }); },
    async update() { await act(async () => tree.update(React.createElement(LiveRoomScreen, props))); },
    async press(label) { const button = this.action(label); assert.ok(button, `missing action: ${label}`); await act(async () => button.props.onPress()); },
    async more() { await act(async () => this.bar.props.onMore()); },
    async closeMenu() { await act(async () => tree.root.findByType('Sheet').props.onClose()); },
    async unmount() { await act(async () => tree.unmount()); },
  };
}
test('the live room opens games directly and suppresses a game panel when room games become disabled', async () => {
  const r = runtime(); await r.mount(); assert.equal(r.game.props.visible, false);
  await act(async () => r.bar.props.onGames()); assert.equal(r.game.props.visible, true);
  r.snapshot.room.games_enabled = false; await r.update(); assert.equal(r.game.props.visible, false);
  await act(async () => r.bar.props.onGames()); assert.equal(r.game.props.visible, false);
  r.snapshot.room.games_enabled = true; await r.update(); assert.equal(r.game.props.visible, false, 'disabled callback must not queue an opening for later');
  await r.unmount();
});
test('large text reserves more conversation space and opening the keyboard preserves the same chat controls', async () => {
  const keyboardState = { visible: false };
  const normal = runtime({ dimensions: { width: 320, height: 690, fontScale: 1 } });
  const large = runtime({ dimensions: { width: 320, height: 690, fontScale: 1.7 }, keyboardState });
  try {
    await normal.mount(); await large.mount();
    const stage = r => r.tree.root.findByProps({ testID: 'room-stage-scroll' });
    assert.ok(stage(large).props.style.maxHeight <= stage(normal).props.style.maxHeight - 60, 'large-text controls must not consume the entire conversation area');
    assert.equal(large.tree.root.findAllByType('MicSeatGrid').length, 1);
    assert.equal(large.tree.root.findAllByType('Input').length, 1);
    await act(async () => large.hearts.props.onPress());
    keyboardState.visible = true; await large.update();
    assert.equal(large.tree.root.findAllByType('MicSeatGrid').length, 0, 'hide the scrollable stage while composing');
    assert.equal(large.tree.root.findAllByType('Input').length, 1);
    assert.equal(large.hearts.props.queued, 1); assert.equal(large.heart.mounts, 1);
    keyboardState.visible = false; await large.update();
    assert.equal(large.tree.root.findAllByType('MicSeatGrid').length, 1);
    assert.equal(large.heart.mounts, 1); assert.equal(large.hearts.props.queued, 1);
  } finally { await normal.unmount(); await large.unmount(); }
});
test('More retains report and leave while host-only controls are grouped outside the everyday menu', async () => {
  const r = runtime(); await r.mount(); await r.more();
  assert.ok(r.actions.includes('Report room')); assert.ok(r.actions.includes('Leave room')); assert.ok(!r.actions.includes('Manage room')); assert.ok(!r.actions.includes('End room for everyone'));
  await r.press('Report room'); assert.ok(r.calls.some(call => call[0] === 'navigate' && call[1] === 'Safety' && call[2].roomId === 'room-a'));
  assert.equal(r.tree.root.findAllByType('Sheet').length, 0);
  await r.more(); await r.press('Leave room'); assert.ok(r.calls.some(call => call[0] === 'leave')); assert.ok(r.calls.some(call => call[0] === 'back'));
  assert.ok(!r.calls.some(call => call[0] === 'live-action' && call[2] === 'end'), 'leaving a room cannot end it for everyone');
  await r.unmount();
});
test('the everyday room menu opens the top supporters ranking', async () => {
  const r = runtime(); await r.mount(); await r.more();
  assert.ok(r.actions.includes('Top supporters'));
  await r.press('Top supporters');
  assert.equal(r.tree.root.findAllByType('Supporters').length, 1);
  await r.unmount();
});
for (const role of ['listener', 'cohost', 'host', 'owner', 'super_admin']) test(`${role} sees only the management scope allowed by its current role`, async () => {
  const r = runtime({ role }); await r.mount(); await r.more();
  assert.equal(r.actions.some(label => label.startsWith('Mic requests')), role !== 'listener');
  const canManage = ['host', 'owner', 'super_admin'].includes(role);
  assert.equal(r.actions.includes('Manage room'), canManage);
  assert.ok(!r.actions.includes('Edit room & settings')); assert.ok(!r.actions.includes('End room for everyone'));
  if (canManage) {
    await r.press('Manage room');
    for (const label of ['Edit room & settings', 'Admin management', 'Moderation history', 'Room block list', 'End room for everyone']) assert.equal(r.actions.includes(label), role === 'host', `${role}: ${label}`);
    assert.equal(r.actions.includes('Moderation Control Center'), ['owner', 'super_admin'].includes(role));
    await r.press('Back to room menu'); assert.ok(r.actions.includes('Report room'));
  }
  await r.unmount();
});
test('ending for everyone requires the destructive confirmation and uses the authenticated room action', async () => {
  const r = runtime({ role: 'host' }); await r.mount(); await r.more(); await r.press('Manage room'); await r.press('End room for everyone');
  assert.ok(!r.calls.some(call => call[0] === 'live-action')); assert.equal(r.alerts.length, 1);
  const [title, , buttons] = r.alerts[0]; assert.match(title, /everyone/); assert.ok(buttons.some(button => button.style === 'cancel'));
  const end = buttons.find(button => button.text === 'End room'); assert.equal(end.style, 'destructive');
  await act(async () => end.onPress());
  assert.deepEqual(r.calls.find(call => call[0] === 'live-action'), ['live-action', 'room-a', 'end']);
  assert.ok(r.calls.some(call => call[0] === 'leave')); assert.ok(r.calls.some(call => call[0] === 'back'));
  await r.unmount();
});
test('the actual chat keeps one heart control and its queued state mounted while menus and games change', async () => {
  const r = runtime(); await r.mount(); assert.equal(r.heart.mounts, 1); assert.equal(r.heart.unmounts, 0);
  await act(async () => r.hearts.props.onPress()); assert.equal(r.hearts.props.queued, 1);
  for (let i = 0; i < 2; i++) { await r.more(); assert.equal(r.hearts.props.queued, 1); await r.closeMenu(); }
  await act(async () => r.bar.props.onGames()); assert.equal(r.game.props.visible, true);
  assert.equal(r.tree.root.findAllByType('Hearts').length, 1); assert.equal(r.heart.mounts, 1); assert.equal(r.heart.unmounts, 0); assert.equal(r.hearts.props.queued, 1);
  r.snapshot.settings.allow_reactions = false; await r.update(); assert.equal(r.hearts.props.enabled, false); assert.equal(r.heart.unmounts, 0);
  await r.unmount(); assert.equal(r.heart.unmounts, 1);
});
test('heart taps reach the full room layer outside chat and stage scrolling without intercepting controls', async () => {
  const r = runtime();
  try {
    await r.mount();
    const viewport = r.tree.root.findByProps({ testID: 'room-heart-viewport' });
    assert.equal(viewport.props.pointerEvents, 'none');
    assert.equal(viewport.props.style.position, 'absolute');
    assert.ok(viewport.props.style.zIndex > 0);
    assert.equal(viewport.parent.children.at(-1), viewport, "hearts render above the room, not under its content");
    assert.equal(viewport.props.style.left, 0); assert.equal(viewport.props.style.right, 0);
    assert.equal(viewport.findAllByType('HeartOverlay').length, 1);
    let parent = viewport.parent;
    while (parent) {
      assert.notEqual(parent.type, 'Scroll'); assert.notEqual(parent.type, 'List');
      parent = parent.parent;
    }
    const origin = { pageX: 300, pageY: 600 };
    await act(() => r.hearts.props.onPress(origin));
    assert.deepEqual(r.calls.find(call => call[0] === 'heart-burst'), ['heart-burst', 1, origin]);
    await r.more(); await r.closeMenu();
    assert.equal(r.heart.mounts, 1); assert.equal(r.hearts.props.queued, 1);
    r.snapshot.settings.allow_reactions = false; await r.update();
    assert.equal(r.tree.root.findAllByType('HeartOverlay').length, 0);
    await act(() => r.hearts.props.onPress(origin));
    assert.equal(r.calls.filter(call => call[0] === 'heart-burst').length, 1, 'host-disabled reactions cannot emit room particles');
  } finally { await r.unmount(); }
});
test('a game deep link cannot open games in a room where games are disabled', async () => {
  const r = runtime({ initialGame: 'chess' }); r.snapshot.room.games_enabled = false;
  await r.mount(); assert.equal(r.game.props.initialGame, 'chess'); assert.equal(r.game.props.visible, false);
  await r.unmount();
});
test('visit-scoped room children use distinct React keys to preserve chat and entrance identity', async () => {
  const r = runtime(), diagnostics = [], previous = console.error;
  console.error = (...args) => { if (String(args[0]).includes('same key')) diagnostics.push(args); else previous(...args); };
  try { await r.mount(); assert.equal(diagnostics.length, 0, 'sibling chat and entrance components must not share a React key'); }
  finally { await r.unmount(); console.error = previous; }
});

test('the active room renders its saved theme and updates the shared backdrop after a host background change', async () => {
  const r = runtime(); r.snapshot.room.theme_key = 'aurora';
  try {
    await r.mount();
    let backdrop = r.tree.root.findByType('RoomBackdrop');
    assert.equal(backdrop.props.themeKey, 'aurora');
    assert.equal(backdrop.props.backgroundUrl, undefined);
    r.snapshot.room.background_url = 'https://media.example/storage/v1/object/public/room-backgrounds/host/room-a/builtin-v1-royal-new.png';
    await r.update();
    backdrop = r.tree.root.findByType('RoomBackdrop');
    assert.equal(backdrop.props.backgroundUrl, r.snapshot.room.background_url);
    assert.equal(backdrop.props.themeKey, 'aurora', 'the backdrop resolves the uploaded mood without rewriting server room identity');
    assert.equal(r.heart.mounts, 1, 'a room backdrop change must not remount the visit');
  } finally { await r.unmount(); }
});

test('a recreated host room waits for its background reset and exposes retry without changing the room visit', async () => {
  const r = runtime({ role: 'host', resetBackground: true });
  r.createdBackground.preparing = true;
  try {
    await r.mount();
    assert.equal(r.creationOptions.requested, true);
    assert.equal(r.creationOptions.admitted, true);
    assert.equal(r.creationOptions.hostId, 'host');
    assert.equal(r.tree.root.findAllByType('Header').length, 0);
    assert.match(JSON.stringify(r.tree.toJSON()), /Preparing your room/);
    r.createdBackground.preparing = false;
    r.createdBackground.error = 'Connection interrupted';
    await r.update();
    assert.equal(r.tree.root.findAllByType('Header').length, 1);
    const retry = r.tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel === 'Retry room background');
    assert.ok(retry);
    await act(async () => retry.props.onPress());
    assert.ok(r.calls.some(call => call[0] === 'retry-background'));
    await act(async () => r.creationOptions.onComplete());
    assert.deepEqual(r.calls.find(call => call[0] === 'params'), ['params', { resetBackground: undefined }]);
    assert.ok(!r.calls.some(call => call[0] === 'leave'));
  } finally { await r.unmount(); }
});


test('the integrated dock keeps one editable draft and one reaction session while games and gifts remain reachable', async () => {
  const r = runtime();
  try {
    await r.mount();
    assert.equal(r.tree.root.findAllByProps({ testID: 'room-primary-toolbar' }).length, 1);
    assert.equal(r.tree.root.findAllByType('Input').length, 1);
    assert.equal(r.tree.root.findAllByType('Hearts').length, 1);
    const buttons = () => r.tree.root.findAllByType('Button');
    for (const label of ['Request microphone', 'Play games together', 'Send gift']) {
      const button = buttons().find(node => node.props.accessibilityLabel === label);
      assert.ok(button, label);
      const style = button.props.style({ pressed: false });
      assert.ok(style.minHeight >= 44 && style.minWidth >= 44, label);
    }
    assert.equal(r.bar.props.expanded, false);
    assert.equal(r.bar.props.gamesAbove, true);
    assert.equal(buttons().filter(node=>node.props.accessibilityLabel==='Play games together').length,1);
    await act(() => r.hearts.props.onPress());
    await act(() => r.tree.root.findByType('Input').props.onChangeText('A draft stays here'));
    assert.equal(r.bar.props.expanded, true, 'typing gives the input its own row without moving its subtree');
    assert.equal(r.tree.root.findByType('Input').props.value, 'A draft stays here');
    assert.equal(r.heart.mounts, 1);
    assert.equal(r.hearts.props.queued, 1);
    assert.ok(r.tree.root.findAllByType('IconButton').some(node => node.props.label === 'Send message'));
    await r.more(); await r.closeMenu();
    assert.equal(r.tree.root.findByType('Input').props.value, 'A draft stays here');
    await act(() => buttons().find(node => node.props.accessibilityLabel === 'Send gift').props.onPress());
    assert.equal(r.tree.root.findByType('GiftTray').props.visible, true);
    assert.equal(r.heart.mounts, 1);
    assert.equal(r.hearts.props.queued, 1);
  } finally { await r.unmount(); }
});

for (const dimensions of [{ width: 320, height: 690, fontScale: 1 }, { width: 390, height: 844, fontScale: 1.7 }]) test(`the composer keeps its own row at ${dimensions.width}dp and font scale ${dimensions.fontScale}`, async () => {
  const r = runtime({ dimensions });
  try {
    await r.mount();
    assert.equal(r.bar.props.expanded, true);
    const toolbar = r.tree.root.findByProps({ testID: 'room-primary-toolbar' });
    const style = Object.assign({}, ...toolbar.props.style);
    assert.equal(style.flexDirection, 'column');
    await act(() => r.hearts.props.onPress());
    await act(() => r.tree.root.findByType('Input').props.onChangeText('Room for a comfortable message'));
    assert.equal(r.tree.root.findByType('Input').props.value, 'Room for a comfortable message');
    assert.equal(r.hearts.props.queued, 1);
    assert.equal(r.heart.mounts, 1);
    assert.equal(r.tree.root.findAllByType('Input').length, 1);
  } finally { await r.unmount(); }
});

test('square activities route to real game choices and retain activity identity while closed', async () => {
 const r=runtime(); try { await r.mount();
 const tiles=()=>r.tree.root.findByType('ActivityTiles'); const panel=()=>r.tree.root.findByType('ActivityPanel');
 for(const [key,game,party] of [['games',undefined,undefined],['dice','dice',undefined],['ludo','ludo',undefined],['truth',undefined,'truth']]) {
  await act(()=>tiles().props.onActivity(key)); assert.equal(r.game.props.visible,true);assert.equal(r.game.props.initialGame,game);assert.equal(r.game.props.initialPartyGame,party);await act(()=>r.game.props.onClose());
 }
 for(const key of ['pk','lucky']) {await act(()=>tiles().props.onActivity(key));assert.equal(panel().props.visible,true);assert.equal(panel().props.activity,key);await act(()=>panel().props.onClose());assert.equal(panel().props.visible,false);assert.equal(panel().props.activity,key);}
 assert.equal(r.calls.some(c=>['live-action','mic'].includes(c[0])),false);
 r.snapshot.room.games_enabled=false;await r.update();assert.equal(r.tree.root.findAllByType('ActivityTiles').length,0);await act(()=>r.bar.props.onGames());assert.equal(r.game.props.visible,false);
 }finally{await r.unmount();}
});
test('PK gifting preserves the intended recipient and refuses self, departed or disabled gifts',async()=>{
 const r=runtime();try{await r.mount();const panel=()=>r.tree.root.findByType('ActivityPanel');const gift=()=>r.tree.root.findByType('GiftTray');
 for(const id of ['viewer','departed']){await act(()=>panel().props.onGift(id));assert.equal(gift().props.visible,false);}
 r.snapshot.room.gifts_enabled=false;await r.update();await act(()=>panel().props.onGift('host'));assert.equal(gift().props.visible,false);
 r.snapshot.room.gifts_enabled=true;await r.update();await act(()=>panel().props.onGift('host'));assert.equal(gift().props.visible,true);assert.equal(gift().props.initialRecipient,'host');
 }finally{await r.unmount();}
});

test('The host can reach the theme picker from More, and a member can use Quiet view without changing room settings', async()=>{
  const r=runtime();
  await r.mount();await r.more();
  assert.ok(!r.action('Themes & room settings'));
  await r.press('Turn on Quiet view');
  assert.equal(r.tree.root.findByType('MicSeatGrid').props.collection,'Minimal');
  assert.equal(r.tree.root.findByType('MicSeatGrid').props.quiet,true);
  assert.equal(r.tree.root.findAllByType('ActivityTiles').length,0);
  assert.equal(r.tree.root.findAllByType('RoomBackdrop').length,0);
  assert.ok(r.calls.some(c=>c[0]==='save-view'&&c[2]==='on'));
  assert.ok(!r.calls.some(c=>c[0]==='live-action'&&c[2]==='settings'));
  await r.more();await r.press('Turn off Quiet view');
  assert.equal(r.tree.root.findAllByType('RoomBackdrop').length,1);
  assert.equal(r.tree.root.findAllByType('ActivityTiles').length,1);
  await r.unmount();
  const host=runtime({role:'host'});await host.mount();await host.more();
  await host.press('Themes & room settings');
  assert.equal(host.tree.root.findAllByType('Settings').length,1);
  await host.unmount();
});

test('listeners and hosts can open their frames and entrances without leaving voice', async () => {
  for (const role of ['listener', 'host']) {
    const r = runtime({ role });
    await r.mount();
    try {
      await r.more();
      await r.press('My frames & entrances');
      assert.ok(r.calls.some(([op, screen]) => op === 'navigate' && screen === 'Cosmetics'));
      assert.ok(!r.calls.some(([op]) => op === 'leave'));
    } finally { await r.unmount(); }
  }
});

test('the entrance preview shortcut opens the entrance catalog directly', async () => {
  const r = runtime({ role: 'listener' });
  await r.mount();
  try {
    await r.more();
    await r.press('Preview entrances');
    assert.deepEqual(r.calls.find(([op])=>op==='navigate'),['navigate','Cosmetics',{showEntrances:true}]);
    assert.ok(!r.calls.some(([op]) => op === 'leave'));
  } finally { await r.unmount(); }
});

test('Live arrivals yield to profile replays, overlays, background and route blur',async()=>{
 const keyboardState={visible:false},r=runtime({keyboardState});await r.mount();
 const events=()=>r.tree.root.findByType('JoinEvent').props;
 try {
  assert.equal(events().paused,false);
  await act(async()=>events().onPerson('host'));
  assert.equal(events().paused,true);
  assert.equal(r.tree.root.findAllByType('QuickProfile').length,1);
  r.screen.focused=false;await r.update();
  assert.equal(r.tree.root.findAllByType('QuickProfile').length,0);
  assert.equal(events().paused,true);
  r.screen.focused=true;await r.update();
  await act(async()=>r.tree.root.findByType('QuickProfile').props.onClose());
  assert.equal(events().paused,false);
  await r.more();assert.equal(events().paused,true);
  await r.closeMenu();assert.equal(events().paused,false);
  await act(async()=>r.bar.props.onGames());assert.equal(events().paused,true);
  await act(async()=>r.game.props.onClose());assert.equal(events().paused,false);
  keyboardState.visible=true;await r.update();assert.equal(events().paused,true);
  keyboardState.visible=false;await r.update();
  await act(async()=>r.states.forEach(cb=>cb('background')));assert.equal(events().paused,true);
  await act(async()=>r.states.forEach(cb=>cb('active')));assert.equal(events().paused,false);
 }finally{await r.unmount();}
});

test("effect preferences change playback locally while voice, reactions and gifts remain available", async () => {
  const r = runtime();
  const props = name => r.tree.root.findByType(name).props;
  try {
    await r.mount();
    assert.equal(props("RoomBackdrop").loadFullScene, true);
    assert.equal(props("RoomAmbience").dense, false);
    assert.equal(props("HeartOverlay").quality, "high");
    assert.equal(r.screen.giftPlayback, true);
    Object.assign(r.effects, { quality: "standard", gifts: false, entrances: false });
    await r.update();
    assert.equal(props("MicSeatGrid").animateIdleFrames, false);
    assert.equal(props("MicSeatGrid").motionEnabled, true);
    assert.equal(props("JoinEvent").entrancesEnabled, false);
    assert.equal(r.screen.giftPlayback, false);
    assert.equal(r.tree.root.findAllByType("RoomAmbience").length, 0);
    assert.equal(props("HeartOverlay").quality, "standard");
    assert.equal(props("GiftTray").enabled, true);
    r.effects.quality = "ultra";
    await r.update();
    assert.equal(props("RoomAmbience").dense, true);
    assert.equal(props("MicSeatGrid").animateIdleFrames, true);
    Object.assign(r.effects, { roomMotion: false, gifts: true });
    await r.update();
    assert.equal(props("MicSeatGrid").motionEnabled, false);
    assert.equal(r.tree.root.findAllByType("HeartOverlay").length, 0);
    assert.equal(r.screen.giftPlayback, true);
    await act(() => r.hearts.props.onPress());
    assert.equal(r.hearts.props.queued, 1);
    assert.equal(r.heart.mounts, 1);
    r.screen.focused = false;
    await r.update();
    assert.equal(props("RoomBackdrop").loadFullScene, false);
    assert.equal(r.screen.giftPlayback, false);
    assert.ok(!r.calls.some(([op]) => ["mic", "leave", "live-action", "heart-burst"].includes(op)));
  } finally { await r.unmount(); }
});

test('only the host has an on-stage background shortcut, and changing panels keeps the visit', async () => {
  for (const role of ['host','listener']) {
    const r=runtime({role});
    try {
      await r.mount();
      const trigger=r.tree.root.findAllByType('Button').find(x=>x.props.accessibilityLabel==='Change room background');
      assert.equal(!!trigger, role==='host');
      if (trigger) {
        await act(async()=>trigger.props.onPress());
        assert.ok(r.tree.root.findByType('Settings'));
        await r.closeMenu();
        assert.equal(r.heart.mounts,1);
      }
    } finally {await r.unmount();}
  }
});

test('a gift to one person is not preselected on the next generic gift action', async () => {
  const r = runtime();
  try {
    await r.mount();
    const tray = () => r.tree.root.findByType('GiftTray');
    await act(async () => r.tree.root.findByType('MicSeatGrid').props.onPerson(r.snapshot.members[0]));
    const card = r.tree.root.findByType('QuickProfile');
    await act(async () => { card.props.onClose(); card.props.onGift('host'); });
    assert.equal(tray().props.visible,true);
    assert.equal(tray().props.initialRecipient,'host');
    await act(async () => tray().props.onClose());
    await act(async () => r.bar.props.onGift());
    assert.equal(tray().props.visible,true);
    assert.equal(tray().props.initialRecipient,null);
    assert.equal(r.heart.mounts,1);
  } finally { await r.unmount(); }
});

test('disabling games closes a pending selection and reenabling them cannot reopen it',async () => {
  const r=runtime();
  try {
    await r.mount();
    await act(async () => r.tree.root.findByType('ActivityTiles').props.onActivity('truth'));
    assert.equal(r.game.props.visible,true);
    r.snapshot.room.games_enabled=false;
    await r.update();
    assert.equal(r.game.props.visible,false);
    r.snapshot.room.games_enabled=true;
    await r.update();
    assert.equal(r.game.props.visible,false);
    await act(async () => r.tree.root.findByProps({accessibilityLabel:'Play games together'}).props.onPress());
    assert.equal(r.game.props.visible,true);
    assert.equal(r.game.props.initialPartyGame,undefined);
  } finally {await r.unmount();}
});

test('Equipped host aura and banner respect themed wallpapers, quiet view and hidden rooms', async () => {
  const r = runtime();
  r.screen.styles = { host: ['room_aura', 'exclusive_banner', 'custom_theme'].map(category => ({
    membership_decorations: { category, tier:8, kind:'vip' }, settings:{accent:'#DDAA55'}
  })) };
  r.snapshot.room.theme_key = 'pavilion';
  await r.mount();
  try {
    assert.deepEqual(r.screen.decorationIds, ['host']);
    const visible = () => r.tree.root.findAllByProps({testID:'room-host-aura'}).length > 0;
    assert.ok(visible());
    assert.ok(r.tree.root.findByType('JoinEvent').props.idleBanner);
    assert.ok(r.tree.root.findAllByProps({testID:'room-host-theme'}).length);
    assert.equal(r.tree.root.findByType('RoomBackdrop').props.themeKey, 'pavilion');
    await r.more(); await r.press('Turn on Quiet view');
    assert.deepEqual(r.screen.decorationIds, []);
    assert.equal(visible(),false);
    assert.ok(!r.tree.root.findByType('JoinEvent').props.idleBanner);
    await r.more(); await r.press('Turn off Quiet view');
    assert.ok(visible());
    r.screen.focused=false;
    await r.update();
    assert.deepEqual(r.screen.decorationIds, []);
    assert.equal(visible(),false);
    assert.ok(!r.calls.some(c=>c[0]==='live-action'&&c[2]==='settings'));
  } finally { await r.unmount(); }
});
