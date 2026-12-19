const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { getRoomTone } = require('./room-tone-harness.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;

function runtime({ width = 390, fontScale = 1, quiet = false, scene = "coast" } = {}) {
  const calls = [];
  const mocks = {
    'react-native': {
      Pressable: 'Button', Text: 'Text', View: 'View', StyleSheet: { create: obj => obj },
      useWindowDimensions: () => ({ width, fontScale }),
    },
    'expo-linear-gradient': { LinearGradient: 'Gradient' },
    '../components/VoiceIcons': new Proxy({}, { get: (_, property) => String(property) }),
    '../components/Avatar': { Avatar: 'Avatar' },
    '../components/RoomPhoto': { RoomPhoto: 'RoomPhoto' },
    './RoomSurface': { IconButton: 'IconButton' },
    './RoomTone': { useRoomTone: () => getRoomTone(scene, null, quiet) },
  };
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync('src/room/RoomHeader.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('module', 'exports', 'require', code)(mod, mod.exports, id => mocks[id] ?? require(id));
  const person = (name, seat) => ({
    user_id: name, seat_number: seat, mic_muted: true,
    profiles: { display_name: name, avatar_url: 'photo-' + name },
  });
  const snapshot = {
    room: { name: 'Glasshouse', category: 'Music', language_code: 'en', created_by: 'Mira',
      room_id: 2121, cover_url: 'room-cover', description: 'Bring one song.' },
    settings: { announcement: 'Slow jams tonight' },
    members: [person('Jo', null), person('Leo', 3), person('Mira', 1), person('Dev', 2)],
    admins: [person('Mira', 1), person('Away', 4)],
  };
  const actions = Object.fromEntries(
    ['Profile', 'Host', 'Audience', 'Speakers', 'Supporters', 'Share'].map(name =>
      ['on' + name, () => { calls.push(name); }]),
  );
  const props = { snapshot, width, fontScale, hearts: 163, viewerId: 'Jo', ...actions, onPerson: member => calls.push(member.user_id) };
  let tree;
  return {
    snapshot, calls,
    async draw(component, changes) {
      const element = React.createElement(mod.exports[component], { ...props, snapshot: { ...snapshot }, ...changes });
      await act(() => { if (tree) tree.update(element); else tree = create(element); });
    },
    all: type => tree.root.findAllByType(type),
    button: label => tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel === label),
    texts: () => tree.root.findAllByType('Text').map(node => node.children.join('')),
    close: async () => { await act(() => tree.unmount()); },
  };
}

test('the room photo opens its own profile, with a direct hold shortcut to the host', async () => {
  const r = runtime();
  await r.draw('RoomHeader');
  try {
    const identity = r.all('Button').find(node => node.props.testID === 'room-identity');
    assert.match(identity.props.accessibilityLabel, /Glasshouse, hosted by Mira. Open room profile/);
    assert.equal(r.all('RoomPhoto')[0].props.uri, 'room-cover');
    identity.props.onPress();
    identity.props.onLongPress();
    assert.deepEqual(r.calls, ['Profile', 'Host']);
  } finally { await r.close(); }
});

test('the room profile updates from visible membership, counts muted seats and preserves every live action', async () => {
  const r = runtime();
  await r.draw('RoomProfile');
  try {
    assert.ok(r.texts().includes('ID 2121 · Music · EN'));
    assert.ok(r.texts().includes('Bring one song.'));
    assert.ok(r.texts().includes('Slow jams tonight'));
    assert.ok(r.texts().includes('163 hearts for this room'));
    assert.deepEqual(r.all('Avatar').map(a => a.props.name), ['Mira', 'Dev', 'Leo', 'Jo']);
    assert.deepEqual(r.snapshot.members.map(p => p.user_id), ['Jo', 'Leo', 'Mira', 'Dev']);
    for (const label of ['View host, Mira', 'View all 4 people here now', 'View 3 on mic',
      'Open Leo, on mic', 'Open Jo, listening', 'Top supporters', 'Invite friends']) {
      const action = r.button(label);
      assert.ok(action, label);
      action.props.onPress();
    }
    assert.deepEqual(r.calls, ['Host', 'Audience', 'Speakers', 'Leo', 'Jo', 'Supporters', 'Share']);
    r.snapshot.members = [r.snapshot.members[0]];
    await r.draw('RoomProfile');
    assert.ok(r.button('View 0 on mic'));
    assert.equal(r.button('Open Leo, on mic'), undefined);
    assert.ok(r.button('View host, Mira'), 'admin record identifies the host without counting them as present');
  } finally { await r.close(); }
});

test('a private room can suppress inviting while retaining the host and welcome actions', async () => {
  const r = runtime({ width: 320, fontScale: 1.8, quiet: true });
  r.snapshot.room.is_private = true;
  r.snapshot.settings = { allow_reactions: false, announcement: 'Bring one song.' };
  r.snapshot.members = [];
  r.snapshot.admins = [];
  await r.draw('RoomProfile', { onShare: undefined, onEdit: () => r.calls.push('Edit') });
  try {
    assert.equal(r.button('Invite friends'), undefined);
    assert.equal(r.all('Avatar').length, 0);
    assert.equal(r.all('Heart').length, 0);
    assert.equal(r.all('Lock').length, 1);
    assert.equal(r.texts().filter(text => text === 'Bring one song.').length, 1);
    assert.ok(r.texts().includes('Edit welcome'));
    r.button('View host').props.onPress();
    assert.deepEqual(r.calls, ['Host']);
  } finally { await r.close(); }
});

test('the three room marks only fill an absent cover and a private room keeps its lock', async () => {
  for (const scene of ['peachfm', 'pavilion', 'slipstream']) {
    const r = runtime({ scene });
    r.snapshot.room.is_private = true;
    r.snapshot.room.cover_url = '';
    await r.draw('RoomHeader', { onShare: undefined });
    try {
      assert.ok(r.all('View').some(n => n.props.testID === 'room-mark-' + scene));
      assert.equal(r.all('Lock').length, 1);
      assert.deepEqual(r.all('Avatar').map(a => a.props.name), ['Jo']);
      r.snapshot.room.cover_url = 'saved-photo';
      await r.draw('RoomHeader');
      assert.equal(r.all('RoomPhoto')[0].props.uri, 'saved-photo');
      assert.ok(!r.all('View').some(n => n.props.testID === 'room-mark-' + scene));
    } finally { await r.close(); }
  }
});

test('the header keeps welcome and supporter actions separate and never substitutes hearts for gift coins', async () => {
  const r = runtime({ scene: 'pavilion' });
  await r.draw('RoomHeader', { giftCoins: 1299 });
  try {
    assert.ok(r.texts().includes('1.2K'));
    assert.equal(r.texts().filter(s => s === 'Slow jams tonight').length, 1);
    const score = () => r.all('Button').find(n => n.props.testID === 'room-score');
    const welcome = () => r.all('Button').find(n => n.props.testID === 'room-welcome');
    score().props.onPress();
    welcome().props.onPress();
    assert.deepEqual(r.calls, ['Supporters', 'Profile']);
    r.snapshot.settings.announcement = '';
    await r.draw('RoomHeader', { giftCoins: 1299 });
    assert.ok(!welcome());
    assert.ok(r.texts().includes('163'));
    assert.ok(r.texts().includes('1.2K'));
    r.snapshot.settings.allow_reactions = false;
    await r.draw('RoomHeader', { giftCoins: 1300 });
    assert.ok(r.texts().includes('1.3K'));
    assert.equal(r.all('Heart').length, 0);
    await r.draw('RoomHeader', { giftCoins: null });
    assert.ok(!score());
  } finally { await r.close(); }
});

test('a compact large-text header leaves the complete welcome and permitted admin shortcut in the profile', async () => {
  const r = runtime({ scene: 'slipstream', width: 320, fontScale: 1.8 });
  await r.draw('RoomHeader', { compact: true, giftCoins: 525 });
  try {
    assert.equal(r.all('Avatar').length, 0);
    assert.ok(!r.texts().includes('Slow jams tonight'));
    const identity = r.all('Button').find(n => n.props.testID === 'room-identity');
    assert.match(identity.props.accessibilityLabel, /ID 2121/);
    identity.props.onPress();
    r.button('4 people, open audience').props.onPress();
    await r.draw('RoomProfile');
    assert.ok(r.texts().includes('Slow jams tonight'));
    assert.ok(!r.button('Room admins'));
    await r.draw('RoomProfile', { onAdmins: () => r.calls.push('Admins') });
    r.button('Room admins').props.onPress();
    assert.deepEqual(r.calls, ['Profile', 'Audience', 'Admins']);
  } finally { await r.close(); }
});
