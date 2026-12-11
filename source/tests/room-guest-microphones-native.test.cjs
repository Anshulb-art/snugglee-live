const { test } = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), ts = require('typescript');
const React = require('react'), { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
function load(file, mocks) {
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  new Function('module', 'exports', 'require', code)(mod, mod.exports, id => {
    if (Object.hasOwn(mocks, id)) return mocks[id];
    if (id.startsWith('.') || id.startsWith('expo-')) return {};
    return require(id);
  }); return mod.exports;
}
const labels = load('src/room/microphoneLabels.ts', {});
test('guest labels subtract only the reserved host and never change the action identifier', () => {
  assert.equal(labels.microphoneLabel(1), 'Host microphone');
  assert.equal(labels.microphoneLabel(7, true), 'Host microphone');
  for (let n = 2; n <= 13; n++) assert.equal(labels.microphoneLabel(n), `Mic ${n - 1}`);
});
function runtime({ user = 'guest', seat = 2, occupiedHostSeat, free = true, locked = false } = {}) {
  const calls = [], snapshot = { room: { id: 'room', created_by: 'host', seat_count: 9 }, members: occupiedHostSeat ? [{ user_id: 'host', seat_number: occupiedHostSeat, profiles: { display_name: 'Room owner' } }] : [], seats: locked ? [{ seat_number: seat, locked: true }] : [], settings: { free_mic_join: free }, me: {} };
  const { SeatPanel } = load('src/room/RoomPanels.tsx', {
    'react-native': { View: 'View', Text: 'Text' },
    '../context/AuthContext': { useAuth: () => ({ profile: { id: user, role: 'user' } }) },
    '../services/roomModeration': require('../src/services/roomModeration'),
    '../services/mic': { controlRoomMic: async args => calls.push(['mic', args]), controlRoomSeat: async args => calls.push(['seat', args]) },
    './LiveRoomProvider': { useLiveRoom: () => ({ snapshot, refresh: async () => calls.push(['refresh']) }) },
    './api': { liveAction: async (...args) => calls.push(['live', ...args]) },
    './RoomSurface': { Sheet: 'Sheet', Action: 'Action', roomStyles: {} },
    './microphoneLabels': labels,
  });
  let tree;
  return {
    calls,
    get tree() { return tree; },
    get actions() { return tree.root.findAllByType('Action'); },
    async mount() { await act(() => { tree = create(React.createElement(SeatPanel, { number: seat, onClose: () => calls.push(['close']), onPerson() {} })); }); },
    async unmount() { await act(() => tree?.unmount()); },
  };
}
test('reserved host microphone cannot be a guest join/request or lock target while the host is away', async () => {
  for (const free of [true, false]) {
    const r = runtime({ seat: 1, free });
    try { await r.mount(); assert.equal(r.tree.root.findByType('Sheet').props.title, 'Host microphone'); assert.equal(r.actions.length, 0); assert.equal(r.calls.length, 0); }
    finally { await r.unmount(); }
  }
});
test('the host can reclaim the actual reserved microphone without a guest number', async () => {
  const r = runtime({ user: 'host', seat: 1 });
  try {
    await r.mount(); assert.equal(r.actions.length, 1); assert.equal(r.actions[0].props.label, 'Join microphone');
    await act(async () => r.actions[0].props.onPress());
    assert.deepEqual(r.calls[0], ['live', 'room', 'join_mic', { seat: 1 }]);
  } finally { await r.unmount(); }
});
test('guest microphone eight joins server seat nine and a microphone request retains that same server ID', async () => {
  for (const free of [true, false]) {
    const r = runtime({ seat: 9, free });
    try {
      await r.mount(); assert.equal(r.tree.root.findByType('Sheet').props.title, 'Mic 8');
      await act(async () => r.actions[0].props.onPress());
      assert.deepEqual(r.calls[0], free ? ['live', 'room', 'join_mic', { seat: 9 }] : ['mic', { roomId: 'room', action: 'request', preferredSeat: 9 }]);
    } finally { await r.unmount(); }
  }
});
test('the owner in a legacy server position still has a host title and cannot be locked as a guest', async () => {
  const r = runtime({ user: 'host', seat: 7, occupiedHostSeat: 7 });
  try {
    await r.mount(); assert.equal(r.tree.root.findByType('Sheet').props.title, 'Host microphone');
    assert.deepEqual(r.actions.map(x => x.props.label), ['View Room owner']);
  } finally { await r.unmount(); }
});
