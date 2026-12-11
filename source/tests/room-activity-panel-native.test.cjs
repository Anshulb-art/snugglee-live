const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function runtime({ userId = 'host' } = {}) {
  let now = Date.parse('2026-10-20T08:00:00.000Z'), serial = 0, tree, props;
  const calls = [], gifts = [], intervals = new Map(), timeouts = new Map(), listeners = new Set();
  const app = { currentState: 'active', addEventListener: (_, fn) => { listeners.add(fn); return { remove: () => listeners.delete(fn) }; } };
  const auth = { session: { user: { id: userId } }, profile: { id: userId } };
  class FakeDate extends Date { constructor(value) { super(value === undefined ? now : value); } static now() { return now; } }
  const rn = { AppState: app, ActivityIndicator: 'ActivityIndicator', Pressable: 'Pressable', Text: 'Text', View: 'View', StyleSheet: { create: x => x } };
  const mocks = {
    'react-native': rn, 'expo-crypto': { randomUUID: () => `00000000-0000-4000-8000-${String(++serial).padStart(12, '0')}` },
    'lucide-react-native': { Gift: 'Gift', Swords: 'Swords', Trophy: 'Trophy' },
    '../components/Avatar': { Avatar: 'Avatar' }, '../context/AuthContext': { useAuth: () => auth },
    '../services/supabase': { supabase: { rpc(name, args) {
      const entry = { name, args }; calls.push(entry);
      const pending = new Promise((resolve, reject) => { entry.resolve = resolve; entry.reject = reject; });
      return { abortSignal(signal) { entry.signal = signal; return pending; } };
    } } },
    './RoomSurface': { ink: {}, roomStyles: {}, Sheet: ({ visible, children, ...p }) => visible ? React.createElement('Sheet', p, children) : null },
  };
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync('src/room/RoomActivityPanel.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function('module', 'exports', 'require', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date', code)(
    mod, mod.exports, id => mocks[id] ?? require(id),
    (fn, delay) => { const id = ++serial; intervals.set(id, { fn, delay }); return id; }, id => intervals.delete(id),
    (fn, delay) => { const id = ++serial; timeouts.set(id, { fn, delay }); return id; }, id => timeouts.delete(id), FakeDate,
  );
  const snapshot = (extra = {}) => ({
    serverTime: new Date(now).toISOString(), canManage: true, canStartPk: true,
    eligible: [{ id: 'host', name: 'Host', seated: true }, { id: 'guest', name: 'Guest', seated: true }, { id: 'listener', name: 'Listener', seated: false }],
    eligibleCount: 3, pk: null, draw: null, ...extra,
  });
  const pk = (extra = {}) => ({
    id: 'pk-a', status: 'pending', host: { id: 'host', name: 'Host', score: 0 }, opponent: { id: 'guest', name: 'Guest', score: 0 },
    expiresAt: new Date(now + 60000).toISOString(), duration: 180, version: 1, ...extra,
  });
  return {
    calls, gifts, intervals, app, auth, snapshot, pk,
    get tree() { return tree; }, get json() { return JSON.stringify(tree.toJSON()); },
    button(label) { return tree.root.findAllByType('Pressable').find(n => n.props.accessibilityLabel === label); },
    async mount(extra = {}) {
      props = { roomId: 'room-a', visible: true, activity: 'pk', onClose() {}, onGift: id => gifts.push(id), ...extra };
      await act(async () => { tree = create(React.createElement(mod.exports.RoomActivityPanel, props)); });
    },
    async update(extra = {}) { props = { ...props, ...extra }; await act(async () => tree.update(React.createElement(mod.exports.RoomActivityPanel, props))); },
    async resolve(index, data = snapshot()) { await act(async () => calls[index].resolve({ data, error: null })); },
    async error(index, error) { await act(async () => calls[index].resolve({ data: null, error })); },
    async reject(index) { await act(async () => calls[index].reject(Error('Connection lost'))); },
    async press(label) { const button = this.button(label); assert.ok(button, `missing ${label}`); await act(async () => button.props.onPress()); },
    async advance(ms) { now += ms; await act(async () => { for (const entry of [...intervals.values()]) if (entry.delay <= ms) entry.fn(); }); },
    async state(state) { app.currentState = state; await act(async () => { for (const listener of [...listeners]) listener(state); }); },
    async unmount() { await act(async () => tree.unmount()); },
  };
}

test('opening a panel only reads; closing aborts reads and removes polling', async () => {
  const r = runtime(); await r.mount({ visible: false });
  assert.equal(r.calls.length, 0);
  await r.update({ visible: true }); assert.equal(r.calls.length, 1);
  assert.equal(r.calls[0].name, 'room_activity');
  assert.deepEqual(r.calls[0].args, { p_room: 'room-a', p_action: 'get', p_payload: {} });
  await r.update({ visible: false }); assert.equal(r.calls[0].signal.aborted, true); assert.equal(r.intervals.size, 0);
  await r.resolve(0); assert.equal(r.tree.toJSON(), null); await r.unmount();
});

test('PK invitation requires an explicitly chosen seated opponent and never auto-starts', async () => {
  const r = runtime(); await r.mount(); await r.resolve(0);
  assert.equal(r.button('Send PK invitation').props.disabled, true);
  assert.ok(!r.button('Choose Listener for PK'));
  await r.press('Choose Guest for PK'); await r.press('1 minute PK');
  await r.press('Send PK invitation'); await r.press('Send PK invitation');
  assert.equal(r.calls.length, 2);
  const request = r.calls[1].args;
  assert.equal(request.p_action, 'start_pk'); assert.equal(request.p_payload.opponentId, 'guest'); assert.equal(request.p_payload.duration, 60);
  assert.match(request.p_payload.requestKey, /^[0-9a-f-]{36}$/); assert.match(request.p_payload.issuedAt, /T08:00:00.000Z$/);
  await r.resolve(1, r.snapshot({ pk: r.pk() }));
  assert.match(r.json, /Waiting for Guest to accept/); assert.ok(!r.button('Accept PK')); await r.unmount();
});

test('only the invited opponent sees consent controls; viewers cannot invite or draw', async () => {
  const opponent = runtime({ userId: 'guest' }); await opponent.mount();
  await opponent.resolve(0, opponent.snapshot({ canManage: false, canStartPk: false, pk: opponent.pk() }));
  await opponent.press('Accept PK'); assert.equal(opponent.calls[1].args.p_action, 'accept_pk');
  assert.equal(opponent.calls[1].args.p_payload.pkId, 'pk-a'); assert.equal(opponent.calls[1].args.p_payload.version, 1);
  await opponent.resolve(1, opponent.snapshot({ canManage: false, canStartPk: false, pk: opponent.pk({ status: 'active', endsAt: new Date(Date.parse('2026-10-20T08:00:00Z') + 180000).toISOString(), version: 2 }) }));
  await opponent.unmount();
  const viewer = runtime({ userId: 'listener' }); await viewer.mount({ activity: 'lucky' });
  await viewer.resolve(0, viewer.snapshot({ canManage: false, canStartPk: false }));
  assert.ok(!viewer.button('Draw a participant')); assert.equal(viewer.calls.length, 1); await viewer.unmount();
});

test('lost draw response retries the exact UUID and issuedAt even after closing and reopening', async () => {
  const r = runtime(); await r.mount({ activity: 'lucky' }); await r.resolve(0); await r.press('Draw a participant');
  const first = structuredClone(r.calls[1].args); await r.reject(1);
  assert.ok(r.button('Retry last action'));
  await r.update({ visible: false }); await r.advance(15000); await r.update({ visible: true }); await r.resolve(2);
  await r.press('Retry last action'); assert.deepEqual(r.calls[3].args, first);
  await r.resolve(3, r.snapshot({ draw: { id: 'draw-a', winner: { id: 'guest', name: 'Guest' }, participantCount: 3, createdAt: first.p_payload.issuedAt } }));
  assert.ok(!r.button('Retry last action')); assert.match(r.json, /LATEST WINNER/); await r.unmount();
});

test('background reads stop, discard stale responses and resume with a single catch-up', async () => {
  const r = runtime(); await r.mount(); await r.advance(5000); assert.equal(r.calls.length, 1);
  await r.state('background'); assert.equal(r.calls[0].signal.aborted, true); await r.advance(15000); assert.equal(r.calls.length, 1);
  await r.resolve(0, r.snapshot({ canManage: false }));
  await r.state('active'); assert.equal(r.calls.length, 2); await r.resolve(1); assert.ok(r.button('Choose Guest for PK'));
  await r.advance(5000); assert.equal(r.calls.length, 3); await r.advance(5000); assert.equal(r.calls.length, 3);
  await r.resolve(2); assert.equal(r.calls.length, 4, 'multiple ticks coalesce to one catch-up');
  await r.unmount(); await r.resolve(3);
});

test('changing room or account discards old snapshots and unconfirmed mutations', async () => {
  const r = runtime(); await r.mount({ activity: 'lucky' }); await r.resolve(0); await r.press('Draw a participant');
  await r.update({ roomId: 'room-b' }); assert.equal(r.calls[1].signal.aborted, true); assert.equal(r.calls[2].args.p_room, 'room-b');
  await r.resolve(1, r.snapshot({ draw: { id: 'old', winner: { id: 'guest', name: 'Old winner' }, participantCount: 3, createdAt: '2026-10-20T08:00:00Z' } }));
  await r.resolve(2); assert.doesNotMatch(r.json, /Old winner/); assert.ok(!r.button('Retry last action'));
  r.auth.session = { user: { id: 'guest' } }; await r.update(); assert.equal(r.calls.length, 4); await r.unmount();
});

test('free draw uses full server count, shows bounded details, and enforces a local cooldown', async () => {
  const r = runtime(); await r.mount({ activity: 'lucky' });
  await r.resolve(0, r.snapshot({ eligibleCount: 125 })); assert.match(r.json, /125/); assert.match(r.json, /and 122 more/);
  await r.press('Draw a participant'); await r.resolve(1, r.snapshot({ eligibleCount: 125, draw: { id: 'draw-a', winner: { id: 'guest', name: 'Guest' }, participantCount: 125, createdAt: '2026-10-20T08:00:00.000Z' } }));
  assert.equal(r.button('Draw a participant').props.disabled, true); assert.match(r.json, /no coins are charged or awarded/);
  await r.press('Draw a participant'); assert.equal(r.calls.length, 2);
  await r.advance(11000); assert.equal(r.button('Draw a participant').props.disabled, false); await r.unmount();
});

test('gift controls omit self and departed participants; huge scores remain bounded and accessible', async () => {
  const r = runtime(); await r.mount();
  await r.resolve(0, r.snapshot({ pk: r.pk({ status: 'active', endsAt: '2026-10-20T08:03:00.000Z', host: { id: 'host', name: 'Host', score: Number.MAX_SAFE_INTEGER }, opponent: { id: 'guest', name: 'Guest', score: 1234567 } }) }));
  assert.ok(!r.button('Gift Host')); await r.press('Gift Guest'); assert.deepEqual(r.gifts, ['guest']);
  const score = r.tree.root.findAllByType('Text').find(n => n.props.accessibilityLabel === `Host: ${Number.MAX_SAFE_INTEGER} coins`);
  assert.equal(score.props.numberOfLines, 1); assert.equal(score.props.adjustsFontSizeToFit, true); assert.equal(score.props.maxFontSizeMultiplier, 1.8);
  await r.advance(5000); await r.resolve(1, r.snapshot({ eligible: [{ id: 'host', name: 'Host', seated: true }], eligibleCount: 1, pk: r.pk({ status: 'active', endsAt: '2026-10-20T08:03:00.000Z' }) }));
  assert.ok(!r.button('Gift Guest')); await r.unmount();
});

test('invalid snapshots show a retry without making an activity mutation', async () => {
  const r = runtime(); await r.mount(); await r.resolve(0, r.snapshot({ eligibleCount: 1 }));
  assert.match(r.json, /could not be loaded/); assert.ok(r.button('Retry loading activity'));
  await r.press('Retry loading activity'); assert.equal(r.calls[1].args.p_action, 'get'); await r.resolve(1); await r.unmount();
});

test('definite transaction rejection releases an intent and never auto-retries a mutation', async () => {
  const r = runtime(); await r.mount({ activity: 'lucky' }); await r.resolve(0); await r.press('Draw a participant');
  await r.error(1, { code: 'P0001', message: 'Wait 10 seconds before the next free draw' });
  assert.ok(!r.button('Retry last action')); assert.match(r.json, /Wait 10 seconds/); assert.equal(r.calls.length, 2);
  await r.press('Draw a participant'); assert.equal(r.calls.length, 3);
  assert.notEqual(r.calls[1].args.p_payload.requestKey, r.calls[2].args.p_payload.requestKey); await r.unmount();
});
