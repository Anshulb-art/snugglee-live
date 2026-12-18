const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function loader(mocks) {
  const cache = new Map();
  function load(relative) {
    const file = path.resolve(relative);
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} }; cache.set(file, module);
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    new Function('module', 'exports', 'require', code)(module, module.exports, id => {
      if (/\.(png|jpg)$/.test(id)) return id;
      if (Object.hasOwn(mocks, id)) return mocks[id];
      if (id.endsWith("/VoiceIcons")) return new Proxy({}, {get: (_,name) => String(name)});
      if (id.startsWith('.')) {
        const candidate = path.resolve(path.dirname(file), id);
        for (const ext of ['.ts', '.tsx']) if (fs.existsSync(candidate + ext)) return load(candidate + ext);
      }
      return require(id);
    });
    return module.exports;
  }
  return load;
}

function discoveryRuntime({ error = null, attendanceError = null, background = null } = {}) {
  const queries = [], rows = {
    rooms: [
      { id: 'room-a', created_by: 'a', background_url: background, theme_key: 'coast', room_id: 50001, name: 'Music night', cover_url: ' https://photos.invalid/room-a.jpg ', category: 'Music', seat_count: 9 },
      { id: 'duplicate-a', created_by: 'a', room_id: 50002, name: 'Duplicate', cover_url: 'https://photos.invalid/other.jpg' },
      { id: 'room-b', created_by: 'b', room_id: 50003, name: 'Game night', cover_url: null, category: 'Games' },
    ],
    room_members: [{ room_id: 'room-a', room_role: 'host', seat_number: 1 }, { room_id: 'room-a', room_role: 'moderator', seat_number: null }],
    profiles: [{ id: 'a', display_name: 'Aria', avatar_url: 'https://photos.invalid/host.jpg' }],
  };
  const supabase = { from(table) {
    const call = { table, filters: [], ordering: [], ids: [] }; queries.push(call);
    const query = {
      select(columns) { call.columns = columns; return query; },
      eq(...args) { call.filters.push(args); return query; },
      order(...args) { call.ordering.push(args); return query; },
      limit(value) { call.limit = value; return query; },
      in(...args) { call.ids.push(args); return query; },
      gt(...args) { call.after = args; return query; },
      then(resolve, reject) {
        const data = rows[table].map(row => Object.fromEntries(call.columns.split(',').map(key => [key, row[key]])));
        return Promise.resolve({ data, error: table === 'rooms' ? error : table === 'room_members' ? attendanceError : null }).then(resolve, reject);
      },
    };
    return query;
  } };
  return { queries, service: loader({ './supabase': { supabase } })('src/services/discovery.ts') };
}

test('discovery carries the persisted room picture through host deduplication and preserves public-room filters and real counts', async () => {
  const { service, queries } = discoveryRuntime();
  const rooms = await service.listLiveRooms(2);
  assert.deepEqual(rooms.map(room => [room.id, room.coverUrl]), [['room-a', 'https://photos.invalid/room-a.jpg'], ['room-b', null]]);
  assert.equal(rooms[0].creator.avatar_url, 'https://photos.invalid/host.jpg');
  assert.notEqual(rooms[0].coverUrl, rooms[0].creator.avatar_url, 'the host portrait must not replace the room picture');
  assert.equal(rooms[0].listenerCount, 2); assert.equal(rooms[0].activeSpeakers, 1);
  assert.deepEqual(queries[0].filters, [['is_live', true], ['is_private', false]]);
  assert.deepEqual(queries[0].ordering, [['is_primary', { ascending: false }], ['updated_at', { ascending: false }]]);
  assert.deepEqual(queries[1].ids, [['room_id', ['room-a', 'room-b']]]);
  assert.equal(queries[1].after[0], 'last_seen_at');
  assert.ok(Math.abs(Date.now() - Date.parse(queries[1].after[1]) - 90000) < 5000);
});

test('a failed attendance query cannot make every room look empty', async () => {
  const { service } = discoveryRuntime({ attendanceError: new Error('database') });
  await assert.rejects(service.listLiveRooms(), /attendance is unavailable/);
});

test('room discovery surfaces a failed read without returning invented covers or querying member data', async () => {
  const error = new Error('Discovery unavailable'), { service, queries } = discoveryRuntime({ error });
  await assert.rejects(service.listLiveRooms(), error);
  assert.equal(queries.length, 1);
});

const rn = {
  View: 'View', Image: 'Image', Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable', ScrollView: 'ScrollView',
  ActivityIndicator: 'ActivityIndicator', RefreshControl: 'RefreshControl', StyleSheet: { create: value => value }, Alert: { alert() {} },
};
function photoLoader(extra = {}) {
  return loader({
    'react-native': rn,
    "../theme/appearance":require("./appearance-fixture.cjs"),
    'expo-linear-gradient': { LinearGradient: 'Gradient' },
    './LiveRoomBackdrop': { LiveRoomBackdrop: 'Backdrop' },
    'lucide-react-native': new Proxy({}, { get: (_, name) => String(name) }),
    './RoomCoverArt': { RoomCoverArt: 'RoomCoverArt' },
    './Avatar': { Avatar: 'Avatar' },
    '../services/discovery': { roomKind: category => /music/i.test(category ?? '') ? 'music' : /game/i.test(category ?? '') ? 'games' : 'talk', ...extra.discovery },
    ...extra.mocks,
  });
}

test('the shared room photo keeps a square crop and uses category artwork for missing or failed photos', async () => {
  const { RoomPhoto } = photoLoader()('src/components/RoomPhoto.tsx'); let tree;
  await act(() => { tree = create(React.createElement(RoomPhoto, { uri: null, category: 'Music', size: 68 })); });
  assert.equal(tree.root.findByType('RoomCoverArt').props.kind, 'music');
  assert.equal(tree.root.findAllByType('Image').length, 0);
  await act(() => tree.update(React.createElement(RoomPhoto, { uri: 'https://photos.invalid/room.jpg', category: 'Music', size: 40.6, borderRadius: 13.8 })));
  const image = tree.root.findByType('Image');
  assert.deepEqual(image.props.source, { uri: 'https://photos.invalid/room.jpg' });
  assert.equal(image.props.resizeMode, 'cover');
  assert.deepEqual(tree.toJSON().props.style, { width: 40.6, height: 40.6, borderRadius: 13.8, overflow: 'hidden' });
  await act(() => image.props.onError());
  assert.equal(tree.root.findByType('RoomCoverArt').props.kind, 'music');
  assert.equal(tree.root.findAllByType('Image').length, 0);
  await act(() => tree.unmount());
});

test('a replacement room photo retries independently and ignores a late failure from the previous picture', async () => {
  const { RoomPhoto } = photoLoader()('src/components/RoomPhoto.tsx'); let tree;
  await act(() => { tree = create(React.createElement(RoomPhoto, { uri: 'https://photos.invalid/old.jpg', size: 68 })); });
  const oldError = tree.root.findByType('Image').props.onError;
  await act(() => oldError());
  await act(() => tree.update(React.createElement(RoomPhoto, { uri: 'https://photos.invalid/new.jpg', size: 68 })));
  await act(() => oldError());
  assert.equal(tree.root.findByType('Image').props.source.uri, 'https://photos.invalid/new.jpg');
  assert.equal(tree.root.findAllByType('RoomCoverArt').length, 0);
  await act(() => tree.unmount());
});

test('Home prioritizes a seated room once and filters by actual size, language and topic', async () => {
  const { HomeRooms } = photoLoader()('src/components/HomeRooms.tsx');
  const base = { publicId: 1, category: 'Music', themeKey: 'moon', languageCode: 'hi', listenerCount: 0, activeSpeakers: 0 };
  const rooms = [
    { ...base, id: 'a', name: 'Quiet' },
    { ...base, id: 'b', name: 'Table', category: 'Games', languageCode: 'en', listenerCount: 5 },
    { ...base, id: 'c', name: 'Unplugged', listenerCount: 18, activeSpeakers: 4 },
  ];
  const joined = [];
  const render = items => React.createElement(HomeRooms, { rooms: items, onJoin: id => joined.push(id) });
  let tree;
  await act(() => { tree = create(render(rooms)); });
  const entries = () => tree.root.findAllByType('Pressable').filter(b => b.props.accessibilityLabel?.startsWith('Join '));
  const choose = async label => act(() => tree.root.findByProps({ accessibilityLabel: label + ' room filter' }).props.onPress());
  const names = () => entries().map(b => b.props.accessibilityLabel.split(',')[0]);
  assert.deepEqual(names(), ['Join Unplugged', 'Join Quiet', 'Join Table']);
  assert.match(entries()[0].props.accessibilityLabel, /18 people, 4 on stage/);
  await act(() => entries()[0].props.onPress());
  await choose('1–5 people');
  assert.deepEqual(names(), ['Join Table']);
  await act(() => entries()[0].props.onPress());
  assert.deepEqual(joined, ['c', 'b']);
  await choose('Hindi');
  assert.deepEqual(names(), ['Join Unplugged', 'Join Quiet']);
  await choose('Games');
  assert.deepEqual(names(), ['Join Table']);
  await act(() => tree.update(render([rooms[0]])));
  assert.deepEqual(names(), ['Join Quiet']);
  assert.equal(tree.root.findAllByType('Backdrop').length, 0, 'no spotlight for empty rooms');
  await act(() => tree.unmount());
});

test('Home offers hosting when empty and retry after a load failure', async () => {
  const { HomeRooms } = photoLoader()('src/components/HomeRooms.tsx');
  const actions = [];
  const render = failed => React.createElement(HomeRooms, { failed, rooms: [],
    onRetry: () => actions.push('retry'), onStart: () => actions.push('create') });
  let tree;
  await act(() => { tree = create(render(false)); });
  await act(() => tree.root.findByType('Pressable').props.onPress());
  await act(() => tree.update(render(true)));
  await act(() => tree.root.findByType('Pressable').props.onPress());
  assert.deepEqual(actions, ['create', 'retry']);
  await act(() => tree.unmount());
});

for (const screen of ['HomeScreen', 'ExploreScreen', 'LiveScreen']) {
  test(`${screen} displays the saved room picture and joins that same room`, async () => {
    const navigationCalls = [], navigation = { navigate: (...args) => navigationCalls.push(args), setOptions() {} };
    const room = { id: 'room-a', publicId: 50001, name: 'Music night', coverUrl: 'https://photos.invalid/shared-room.jpg', category: 'Music',
      description: 'Welcome', languageCode: 'en', listenerCount: 2, activeSpeakers: 1, creator: { display_name: 'Aria' } };
    const quiet = new Proxy({}, { get: () => () => null });
    const query = { select() { return query; }, eq() { return query; }, order() { return query; }, limit() { return query; }, in() { return query; },
      then(resolve, reject) { return Promise.resolve({ data: [] }).then(resolve, reject); } };
    const load = photoLoader({
      discovery: { listLiveRooms: async () => [room], listPeople: async () => [], filterPeople: rows => rows },
      mocks: {
        'expo-status-bar': { StatusBar: () => null },
        'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 24, bottom: 12 }) },
        '@react-navigation/native': { useNavigation: () => navigation, useFocusEffect: fn => React.useEffect(fn, [fn]) },
        'lucide-react-native': new Proxy({}, { get: (_, name) => String(name) }),
        '../services/supabase': { supabase: { from: () => query } },
        '../services/messaging': {},
        '../context/AuthContext': { useAuth: () => ({ profile: { id: 'viewer' } }) },
        '../components/SafeRNChild': { safeRNChild: value => value },
        '../components/BrandLogo': quiet, '../components/HomeHeroCarousel': quiet,
        '../components/HomeQuickActions': quiet, '../components/HomeRankingStrip': quiet,
        '../components/HomeGamesSection': quiet, '../gaming/GamingLounge': quiet,
        '../components/Avatar': quiet,
        '../components/OfficialTag': { isOfficialIdentity: () => false, OfficialTag: () => null },
      },
    });
    const Component = load(`src/screens/${screen}.tsx`)[screen]; let tree;
    await act(async () => { tree = create(React.createElement(Component)); for (let i = 0; i < 8; i++) await Promise.resolve(); });
    assert.equal(tree.root.findByType('Image').props.source.uri, room.coverUrl);
    assert.equal(tree.root.findByType('Image').props.resizeMode, 'cover');
    const photo = tree.root.findByProps({ testID: 'room-photo' });
    let button = photo.parent;
    while (button && button.type !== 'Pressable') button = button.parent;
    assert.ok(button, 'the room picture remains inside its room navigation control');
    await act(() => button.props.onPress());
    assert.deepEqual(navigationCalls.at(-1), ['Room', { roomId: 'room-a' }]);
    await act(() => tree.unmount());
  });
}

test('discovery resolves the installed Sky Loft preset and never exposes custom background URLs', async () => {
  const preset = 'https://storage.invalid/room-backgrounds/a/room-a/builtin-v1-skyloft-12345678-1234-1234-1234-123456789abc.jpg?x=1';
  const [loft] = await discoveryRuntime({ background: preset }).service.listLiveRooms();
  assert.equal(loft.themeKey, 'skyloft');
  assert.equal(loft.themeName, 'Sky Loft');
  assert.ok(!JSON.stringify(loft).includes('storage.invalid'));
  const [custom] = await discoveryRuntime({ background: 'https://unrelated.invalid/x.jpg' }).service.listLiveRooms();
  assert.equal(custom.themeName, undefined);
  assert.ok(!JSON.stringify(custom).includes('unrelated.invalid'));
  const [coast] = await discoveryRuntime().service.listLiveRooms();
  assert.equal(coast.themeName, 'Blue Hour');
});

test('the room portrait uses preset art only for attended rooms without a cover', async () => {
  const { DiscoveryPortrait } = photoLoader()('src/components/DiscoveryPortrait.tsx');
  const room = { themeName: 'Sky Loft', themeKey: 'skyloft', listenerCount: 2, creator: { display_name: 'Aria', avatar_url: 'aria.png' } };
  const render = patch => React.createElement(DiscoveryPortrait, { room: { ...room, ...patch }, size: 64 });
  let tree;
  await act(() => { tree = create(render({})); });
  assert.equal(tree.root.findByType('Backdrop').props.themeKey, 'skyloft');
  assert.equal(tree.root.findByType('Avatar').props.uri, 'aria.png');
  await act(() => tree.update(render({ coverUrl: 'room.jpg' })));
  assert.equal(tree.root.findAllByType('Backdrop').length, 0);
  assert.equal(tree.root.findByType('Image').props.source.uri, 'room.jpg');
  await act(() => tree.update(render({ listenerCount: 0 })));
  assert.equal(tree.root.findAllByType('Avatar').length, 0);
  assert.equal(tree.root.findAllByType('Backdrop').length, 0);
  await act(() => tree.unmount());
});
