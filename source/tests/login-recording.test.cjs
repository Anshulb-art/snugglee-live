const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const user = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const otherUser = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const sessionId = '11111111-1111-4111-8111-111111111111';
const otherSessionId = '22222222-2222-4222-8222-222222222222';
const session = (userId = user, id = sessionId, suffix = 'signature') => ({
  user: { id: userId },
  access_token: `header.${Buffer.from(JSON.stringify({ sub: userId, session_id: id })).toString('base64url')}.${suffix}`,
});
const plain = value => JSON.parse(JSON.stringify(value));
const settle = () => new Promise(resolve => setImmediate(resolve));

function load(options = {}) {
  const exports = {};
  const modules = {
    '@react-native-async-storage/async-storage': options.storage || { getItem: async () => null, setItem: async () => {} },
    'react-native': {
      Platform: { OS: options.os || 'android' },
      AppState: options.appState || { addEventListener: () => ({ remove() {} }) },
    },
    'expo-application': options.application || { nativeApplicationVersion: '3.9.5', nativeBuildVersion: '95', applicationId: 'com.snugglee.app' },
    'expo-device': options.device || { manufacturer: 'Samsung', brand: 'samsung', modelName: 'SM-S921B', modelId: null, osName: 'vendor/full/build/fingerprint', osVersion: '16', deviceType: 1, isDevice: true },
    'expo-constants': { expoConfig: { version: '99.9.9' } },
    './supabase': { supabase: options.supabase || {} },
  };
  const code = ts.transpileModule(fs.readFileSync('src/services/loginRecording.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, { exports, require: name => modules[name], AbortController, setTimeout, clearTimeout });
  return exports;
}

function harness(options = {}) {
  const api = load(), writes = [], calls = [], timers = new Map();
  const storage = options.storage || new Map();
  let now = 0, nextTimer = 0;
  const recorder = api.createLoginRecorder({
    storage: {
      getItem: async key => storage.get(key) || null,
      setItem: async (key, value) => { writes.push(value); storage.set(key, value); },
    },
    payload: api.collectLoginPayload,
    record: async (current, body, signal) => {
      calls.push({ session: current, body: plain(body), signal });
      return options.record ? options.record(current, body, signal, calls.length) : true;
    },
    now: () => now,
    schedule: (work, delay) => { const id = ++nextTimer; timers.set(id, { work, at: now + delay }); return id; },
    cancel: id => timers.delete(id),
  });
  async function advance(milliseconds = 0) {
    const end = now + milliseconds;
    for (let guard = 0; guard < 30; guard++) {
      const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      now = next[1].at; timers.delete(next[0]); next[1].work(); await settle();
    }
    now = end;
  }
  return { api, recorder, storage, writes, calls, timers, advance };
}

test('Android login diagnostics contain native model/app details and no personal or persistent identifiers', () => {
  const payload = plain(load().collectLoginPayload());
  assert.deepEqual(payload.device, {
    platform: 'android', manufacturer: 'Samsung', brand: 'samsung', model_name: 'SM-S921B', model_id: null,
    os_name: 'Android', os_version: '16', app_version: '3.9.5', app_build: '95', application_id: 'com.snugglee.app',
    device_type: 'phone', is_physical: true,
  });
  assert.equal(payload.client_user_agent, 'Snugglee/3.9.5 (android; Android 16; Samsung SM-S921B; build/95)');
  assert.deepEqual(Object.keys(payload).sort(), ['client_user_agent', 'device']);
  assert.ok(!JSON.stringify(payload).includes('fingerprint'));
});

test('iOS records model identifier, iPadOS, native build and simulator status without deviceName', () => {
  const payload = plain(load({ os: 'ios', device: {
    manufacturer: 'Apple', brand: 'Apple', modelName: 'iPad Pro', modelId: 'iPad16,3',
    osName: 'iPadOS', osVersion: '26.0', deviceType: 2, isDevice: false, deviceName: "Alex's private tablet",
  } }).collectLoginPayload());
  assert.equal(payload.device.platform, 'ios');
  assert.equal(payload.device.model_id, 'iPad16,3');
  assert.equal(payload.device.os_name, 'iPadOS');
  assert.equal(payload.device.device_type, 'tablet');
  assert.equal(payload.device.is_physical, false);
  assert.equal(payload.device.app_version, '3.9.5', 'OTA config must not replace the native version');
  assert.ok(!JSON.stringify(payload).includes('private'));
});

test('unknown hardware stays nullable and malformed or excessive strings are bounded', () => {
  const api = load();
  const unknown = plain(api.buildLoginPayload({ platform: 'ios' }));
  assert.equal(unknown.device.model_name, null);
  assert.equal(unknown.device.is_physical, null);
  assert.equal(unknown.device.device_type, 'unknown');
  const huge = plain(api.buildLoginPayload({
    platform: 'android', manufacturer: '\r\n' + 'x'.repeat(500), brand: false,
    modelName: 'm'.repeat(500), modelId: 'i'.repeat(500), osVersion: 'o'.repeat(500),
    appVersion: 'a'.repeat(500), appBuild: 'b'.repeat(500), applicationId: 'c'.repeat(500),
  }));
  assert.equal(huge.device.manufacturer.length, 80);
  assert.equal(huge.device.model_name.length, 120);
  assert.equal(huge.device.os_version.length, 80);
  assert.equal(huge.device.app_version.length, 40);
  assert.equal(huge.device.app_build.length, 40);
  assert.equal(huge.device.application_id.length, 160);
  assert.equal(huge.device.brand, null);
  assert.ok(!huge.client_user_agent.includes('\r') && huge.client_user_agent.length <= 512);
});

test('restored sessions, repeated SIGNED_IN, token refresh and remount produce one login record', async () => {
  const h = harness(), s = session();
  h.recorder.onAuthEvent('INITIAL_SESSION', s);
  h.recorder.onAuthEvent('SIGNED_IN', s);
  assert.equal(h.calls.length, 0, 'auth callback must not request storage or network under its lock');
  assert.equal(h.timers.size, 1);
  await h.advance();
  h.recorder.onAuthEvent('SIGNED_IN', s);
  h.recorder.onAuthEvent('TOKEN_REFRESHED', session(user, sessionId, 'new-token'));
  h.recorder.retry(); await h.advance();
  assert.equal(h.calls.length, 1);
  assert.equal(h.writes.length, 1);
  assert.ok(!h.writes[0].includes(s.access_token), 'persistent marker must not include bearer credentials');
  h.recorder.dispose();
  const restored = harness({ storage: h.storage });
  restored.recorder.onAuthEvent('INITIAL_SESSION', s); await restored.advance();
  assert.equal(restored.calls.length, 0);
});

test('failed requests retry with the refreshed token, stop after three tries and retry on a later foreground', async () => {
  const h = harness({ record: (_s, _p, _signal, count) => count > 3 });
  h.recorder.onAuthEvent('SIGNED_IN', session()); await h.advance();
  assert.equal(h.calls.length, 1);
  const fresh = session(user, sessionId, 'refreshed');
  h.recorder.onAuthEvent('TOKEN_REFRESHED', fresh);
  await h.advance(2000); assert.equal(h.calls.length, 2);
  assert.equal(h.calls[1].session.access_token, fresh.access_token);
  await h.advance(10000); assert.equal(h.calls.length, 3);
  h.recorder.retry(); await h.advance(59000); assert.equal(h.calls.length, 3);
  await h.advance(1000); h.recorder.retry(); await h.advance();
  assert.equal(h.calls.length, 4); assert.equal(h.writes.length, 1);
  h.recorder.onAuthEvent('TOKEN_REFRESHED', fresh); await h.advance(); assert.equal(h.calls.length, 4);
});

test('an account switch cancels the old request and cannot mark or submit the new account with the old token', async () => {
  let finishOld;
  const h = harness({ record: (_s, _p, _signal, count) => count === 1 ? new Promise(resolve => { finishOld = resolve; }) : true });
  const first = session(), second = session(otherUser, otherSessionId);
  h.recorder.onAuthEvent('SIGNED_IN', first); await h.advance();
  h.recorder.onAuthEvent('SIGNED_IN', second); await h.advance();
  assert.equal(h.calls.length, 2);
  assert.equal(h.calls[0].signal.aborted, true);
  assert.equal(h.calls[1].session.access_token, second.access_token);
  finishOld(true); await settle();
  assert.deepEqual(JSON.parse(h.writes[0]), [`${otherUser}:${otherSessionId}`]);
  assert.equal(h.writes.length, 1);
});

test('signout and provider cleanup cancel scheduled work; token refresh alone does not invent a login', async () => {
  const h = harness();
  h.recorder.onAuthEvent('TOKEN_REFRESHED', session()); await h.advance(); assert.equal(h.calls.length, 0);
  h.recorder.onAuthEvent('SIGNED_IN', session()); h.recorder.onAuthEvent('SIGNED_OUT', null);
  await h.advance(); assert.equal(h.calls.length, 0);
  h.recorder.onAuthEvent('SIGNED_IN', session()); h.recorder.dispose(); await h.advance();
  assert.equal(h.calls.length, 0); assert.equal(h.timers.size, 0);
});

test('malformed JWTs and mismatched accounts never supply a fabricated session or identity to the backend', async () => {
  const h = harness();
  for (const bad of [
    { user: { id: user }, access_token: 'broken' },
    { ...session(), user: { id: otherUser } },
    session(user, 'not-a-session-id'),
  ]) { h.recorder.onAuthEvent('SIGNED_IN', bad); await h.advance(); }
  assert.equal(h.calls.length, 0);
  assert.equal(h.api.loginSessionKey(session()), `${user}:${sessionId}`);
});

test('native auth integration invokes authenticated record-login outside the auth lock and cleans up listeners', async () => {
  let auth, foreground, locked = false, removed = 0, unsubscribed = 0;
  const invokes = [];
  const api = load({
    appState: { addEventListener: (_name, fn) => { foreground = fn; return { remove() { removed++; } }; } },
    supabase: {
      auth: { onAuthStateChange: fn => { auth = fn; return { data: { subscription: { unsubscribe() { unsubscribed++; } } } }; } },
      functions: { invoke: async (name, options) => { assert.equal(locked, false); invokes.push({ name, options }); return { data: { recorded: true }, error: null }; } },
    },
  });
  const cleanup = api.startLoginRecording();
  const s = session(); locked = true;
  assert.equal(auth('INITIAL_SESSION', s), undefined); assert.equal(invokes.length, 0);
  locked = false; await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(invokes.length, 1); assert.equal(invokes[0].name, 'record-login');
  assert.equal(invokes[0].options.method, 'POST');
  assert.equal(invokes[0].options.headers.Authorization, `Bearer ${s.access_token}`);
  assert.deepEqual(Object.keys(invokes[0].options.body).sort(), ['client_user_agent', 'device']);
  assert.equal(invokes[0].options.body.device.model_name, 'SM-S921B');
  assert.ok(invokes[0].options.signal instanceof AbortSignal);
  auth('TOKEN_REFRESHED', session(user, sessionId, 'refreshed')); foreground('active');
  await new Promise(resolve => setTimeout(resolve, 25)); assert.equal(invokes.length, 1);
  cleanup(); assert.equal(unsubscribed, 1); assert.equal(removed, 1);
});
