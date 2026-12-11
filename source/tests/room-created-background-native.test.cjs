const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function runtime() {
  const calls = [], completions = [], refreshes = [];
  const m = { exports: {} };
  new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/room/useCreatedRoomBackground.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
  }).outputText)(m, m.exports, id => id === './api' ? {
    liveAction: (...args) => new Promise((resolve, reject) => calls.push({ args, resolve, reject })),
  } : require(id));
  let result, tree, props;
  function Probe(p) { result = m.exports.useCreatedRoomBackground(p); return null; }
  const defaults = {
    requested: true, roomId: 'room-a', userId: 'host', hostId: 'host', admitted: true,
    backgroundUrl: 'https://example.com/old-photo.jpg',
    onComplete: () => completions.push('a'), refresh: async () => { refreshes.push('a'); },
  };
  const element = strict => strict ? React.createElement(React.StrictMode, null, React.createElement(Probe, props)) : React.createElement(Probe, props);
  let strictMode = false;
  return {
    calls, completions, refreshes,
    get result() { return result; },
    async mount(extra = {}, strict = false) { strictMode = strict; props = { ...defaults, ...extra }; await act(async () => { tree = create(element(strict)); }); },
    async update(extra = {}) { props = { ...props, ...extra }; await act(async () => tree.update(element(strictMode))); },
    async resolve(index = 0) { await act(async () => calls[index].resolve({ ok: true })); },
    async reject(index = 0, message = 'Connection lost') { await act(async () => calls[index].reject(Error(message))); },
    async retry() { await act(async () => result.retry()); },
    async unmount() { await act(async () => tree.unmount()); },
  };
}

test('created-room reset waits for admission and confirmed host identity', async () => {
  const r = runtime();
  await r.mount({ admitted: false, hostId: undefined });
  assert.equal(r.calls.length, 0); assert.equal(r.result.preparing, true);
  await r.update({ admitted: true, hostId: 'another-host' });
  assert.equal(r.calls.length, 0); assert.equal(r.result.preparing, false);
  await r.update({ hostId: 'host' });
  assert.equal(r.calls.length, 1); assert.equal(r.result.preparing, true);
  assert.deepEqual(r.calls[0].args, ['room-a', 'settings', { background: '' }]);
  await r.resolve();
  assert.deepEqual(r.completions, ['a']); assert.deepEqual(r.refreshes, ['a']);
  assert.equal(r.result.preparing, false); assert.equal(r.result.error, '');
  await r.unmount();
});

test('effect replay and changing callbacks cannot duplicate a pending reset; completion uses current callbacks', async () => {
  const r = runtime(); await r.mount({}, true);
  assert.equal(r.calls.length, 1);
  await r.update({ onComplete: () => r.completions.push('latest'), refresh: async () => r.refreshes.push('latest') });
  await r.retry();
  assert.equal(r.calls.length, 1);
  await r.resolve();
  assert.deepEqual(r.completions, ['latest']); assert.deepEqual(r.refreshes, ['latest']);
  await r.update({ backgroundUrl: 'https://example.com/stale-snapshot.jpg' });
  await r.retry();
  assert.equal(r.calls.length, 1); assert.equal(r.completions.length, 1);
  await r.unmount();
});

test('absent background completes without mutation; ordinary room entry never resets a background', async () => {
  const r = runtime(); await r.mount({ backgroundUrl: null });
  assert.equal(r.calls.length, 0); assert.deepEqual(r.completions, ['a']);
  assert.equal(r.refreshes.length, 0); assert.equal(r.result.preparing, false);
  await r.update({ backgroundUrl: 'https://example.com/now-custom.jpg' });
  assert.equal(r.calls.length, 0); assert.equal(r.completions.length, 1);
  await r.update({ requested: false, roomId: 'ordinary-room' });
  assert.equal(r.calls.length, 0); assert.equal(r.result.preparing, false);
  await r.unmount();
});

test('ambiguous failure retains the flag and exposes retry; a refresh failure never retries a confirmed mutation', async () => {
  const r = runtime();
  await r.mount({ refresh: async () => { r.refreshes.push('failed-read'); throw Error('Snapshot failed'); } });
  await r.reject();
  assert.equal(r.result.preparing, false); assert.equal(r.result.error, 'Connection lost');
  assert.equal(r.completions.length, 0); assert.equal(r.refreshes.length, 0);
  await r.update({ backgroundUrl: 'https://example.com/still-old.jpg' });
  assert.equal(r.calls.length, 1);
  await r.retry(); assert.equal(r.calls.length, 2); assert.equal(r.result.preparing, true);
  assert.deepEqual(r.calls[1].args, ['room-a', 'settings', { background: '' }]);
  await r.resolve(1);
  assert.deepEqual(r.completions, ['a']); assert.deepEqual(r.refreshes, ['failed-read']);
  assert.equal(r.result.error, ''); assert.equal(r.result.preparing, false);
  await r.retry(); assert.equal(r.calls.length, 2);
  await r.unmount();
});

test('a refreshed empty snapshot resolves an ambiguous failure without another write', async () => {
  const r = runtime(); await r.mount();
  await r.update({ backgroundUrl: null });
  assert.equal(r.completions.length, 0);
  await r.reject();
  assert.equal(r.calls.length, 1); assert.deepEqual(r.completions, ['a']);
  assert.equal(r.result.preparing, false); assert.equal(r.result.error, '');
  await r.unmount();
});

test('late responses after switching rooms or unmounting do not complete or refresh another destination', async () => {
  const r = runtime(); await r.mount();
  await r.update({ roomId: 'room-b', onComplete: () => r.completions.push('b'), refresh: async () => r.refreshes.push('b') });
  assert.equal(r.calls.length, 2);
  await r.resolve(0);
  assert.deepEqual(r.completions, []); assert.deepEqual(r.refreshes, []);
  assert.equal(r.result.preparing, true);
  await r.resolve(1);
  assert.deepEqual(r.completions, ['b']); assert.deepEqual(r.refreshes, ['b']);
  await r.update({ roomId: 'room-c' });
  assert.equal(r.calls.length, 3);
  await r.unmount(); await r.resolve(2);
  assert.deepEqual(r.completions, ['b']); assert.deepEqual(r.refreshes, ['b']);
});

test('confirmed reset waits through an admission interruption without repeating the write; errors clear with account scope', async () => {
  const r = runtime(); await r.mount();
  await r.update({ admitted: false }); await r.resolve();
  assert.deepEqual(r.completions, []); assert.equal(r.result.preparing, true);
  await r.update({ admitted: true });
  assert.equal(r.calls.length, 1); assert.deepEqual(r.completions, ['a']);
  await r.update({ userId: 'next-host', hostId: 'next-host' }); await r.reject(1, 'Old account failed');
  assert.equal(r.result.error, 'Old account failed');
  await r.update({ userId: 'another', hostId: 'another' });
  assert.equal(r.result.error, ''); assert.equal(r.result.preparing, true);
  await r.unmount();
});
