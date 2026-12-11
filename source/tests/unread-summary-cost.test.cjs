const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

const counts = value => ({ directUnread: value, systemUnread: value + 1, messageUnread: value + 2, bagUnread: value + 3 });
function runtime() {
  const requests = [], timers = new Map(), listeners = new Set(), values = new Map();
  let nextTimer = 0, tree;
  const auth = { session: { user: { id: 'user-a' } } };
  const AppState = { currentState: 'active', addEventListener(_event, callback) { listeners.add(callback); return { remove() { listeners.delete(callback); } }; } };
  const mocks = {
    'react-native': { AppState },
    '@react-navigation/native': { useFocusEffect: callback => React.useEffect(callback, [callback]) },
    '../context/AuthContext': { useAuth: () => auth },
    '../services/supabase': { supabase: { rpc(name) { assert.equal(name, 'unread_summary'); return new Promise((resolve, reject) => requests.push({ user: auth.session?.user.id, resolve, reject })); } } },
  };
  const code = ts.transpileModule(fs.readFileSync('src/hooks/useUnreadSummary.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', 'setInterval', 'clearInterval', code)(mod, mod.exports, name => mocks[name] ?? require(name), (callback, interval) => { const id = ++nextTimer; timers.set(id, { callback, interval }); return id; }, id => timers.delete(id));
  function Probe({ id }) { const summary = mod.exports.useUnreadSummary(); values.set(id, summary); return null; }
  const render = ids => React.createElement(React.Fragment, null, ids.map(id => React.createElement(Probe, { key: id, id })));
  return {
    requests, timers, listeners, auth, values,
    async mount(ids = ['tabs']) { await act(async () => { tree = create(render(ids)); }); },
    async update(ids) { await act(async () => tree.update(render(ids))); },
    async finish(index, data = counts(2), error = null) { await act(async () => requests[index].resolve({ data, error })); },
    async reject(index) { await act(async () => requests[index].reject(new Error('network failed'))); },
    async poll() { await act(async () => { for (const { callback } of timers.values()) callback(); }); },
    async state(state) { await act(async () => { AppState.currentState = state; for (const callback of listeners) callback(state); }); },
    async refresh(id = 'tabs') { await act(async () => { void values.get(id).refresh(); }); },
    async refreshThenUnmount() { await act(() => { void values.get('tabs').refresh(); tree.unmount(); }); },
    async unmount() { await act(async () => tree.unmount()); },
  };
}

test('tabs and profile share one foreground unread request stream and timer', async () => {
  const r = runtime();
  try {
    await r.mount(['tabs', 'profile']);
    assert.equal(r.requests.length, 1); assert.equal(r.timers.size, 1); assert.equal(r.listeners.size, 1);
    assert.equal([...r.timers.values()][0].interval, 15000);
    await r.finish(0, counts(7));
    assert.equal(r.values.get('tabs').messageUnread, 9); assert.equal(r.values.get('profile').bagUnread, 10);
    await r.refresh('tabs'); await r.refresh('profile'); await r.poll();
    assert.equal(r.requests.length, 2, 'concurrent consumers cannot start overlapping reads');
    await r.finish(1, counts(8));
    assert.equal(r.values.get('profile').directUnread, 8);
  } finally { await r.unmount(); }
});

test('background polling and refreshes pause, then one foreground read catches up', async () => {
  const r = runtime();
  try {
    await r.mount(['tabs', 'profile']); await r.finish(0);
    await r.state('background'); await r.poll(); await r.refresh();
    assert.equal(r.requests.length, 1);
    await r.state('active'); assert.equal(r.requests.length, 2);
    await r.finish(1, counts(10)); assert.equal(r.values.get('profile').directUnread, 10);
  } finally { await r.unmount(); }
});

test('a response from an earlier foreground epoch is ignored and followed by one catchup', async () => {
  const r = runtime();
  try {
    await r.mount(); await r.state('background'); await r.state('active'); await r.poll();
    assert.equal(r.requests.length, 1);
    await r.finish(0, counts(99));
    assert.equal(r.values.get('tabs').directUnread, 0); assert.equal(r.requests.length, 2);
    await r.finish(1, counts(3));
    assert.equal(r.values.get('tabs').directUnread, 3); assert.equal(r.requests.length, 2);
  } finally { await r.unmount(); }
});

test('switching accounts clears counts and drops a previous account response', async () => {
  const r = runtime();
  try {
    await r.mount(); r.auth.session = { user: { id: 'user-b' } }; await r.update(['tabs']);
    assert.equal(r.requests.length, 2); assert.equal(r.requests[1].user, 'user-b');
    await r.finish(0, counts(90)); assert.equal(r.values.get('tabs').directUnread, 0);
    await r.finish(1, counts(5)); assert.equal(r.values.get('tabs').directUnread, 5);
    r.auth.session = null; await r.update(['tabs']);
    assert.equal(r.values.get('tabs').bagUnread, 0); assert.equal(r.timers.size, 0);
  } finally { await r.unmount(); }
});

test('the final unsubscribe clears listeners, timer and cached counts before remount', async () => {
  const r = runtime();
  try {
    await r.mount(['tabs', 'profile']); await r.finish(0, counts(8));
    await r.update(['profile']); assert.equal(r.timers.size, 1);
    await r.update([]); assert.equal(r.timers.size, 0); assert.equal(r.listeners.size, 0);
    await r.update(['profile']); assert.equal(r.values.get('profile').directUnread, 0);
    assert.equal(r.requests.length, 2); assert.equal(r.timers.size, 1);
    await r.finish(1, counts(4)); assert.equal(r.values.get('profile').directUnread, 4);
  } finally { await r.unmount(); }
});

test('failed reads preserve existing badges and a later poll can recover', async () => {
  const r = runtime();
  try {
    await r.mount(); await r.finish(0, counts(4)); await r.poll(); await r.reject(1);
    assert.equal(r.values.get('tabs').directUnread, 4);
    await r.poll(); await r.finish(2, null, { message: 'server error' });
    assert.equal(r.values.get('tabs').directUnread, 4);
    await r.poll(); await r.finish(3, counts(6)); assert.equal(r.values.get('tabs').directUnread, 6);
  } finally { await r.unmount(); }
});


test('a queued refresh cannot start after its final consumer leaves', async () => {
  const r = runtime();
  await r.mount(); await r.finish(0, counts(1));
  await r.refreshThenUnmount();
  assert.equal(r.requests.length, 1, 'cancel the queued microtask before it calls an RPC under a new account');
  assert.equal(r.timers.size, 0); assert.equal(r.listeners.size, 0);
});
