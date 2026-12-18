const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

// Keep the observer mounted after the provider leaves. Only native services
// and authorization are mocked; the RTC effects and LiveKit lease are real.
async function setup(t, native = {}) {
  const events = new Proxy({}, { get: (_, event) => event });
  class Room extends EventEmitter {
    remoteParticipants = new Map();
    localParticipant = {
      audioTrackPublications: new Map(),
      setMicrophoneEnabled: async enabled => native.mic?.(enabled),
    };
    async connect() { await native.connect?.(); }
    async disconnect() { await native.disconnect?.(); }
  }
  const engine = new Proxy({ release: sync => native.release?.(sync) }, {
    get: (target, key) => target[key] ?? (() => 0),
  });
  const modules = {
    react: React,
    'react-native': { Platform: { OS: 'android' }, AppState: { addEventListener: () => ({ remove() {} }) } },
    'react-native-agora': { createAgoraRtcEngine: () => engine, ChannelProfileType: {}, ClientRoleType: {} },
    '@livekit/react-native': { registerGlobals() {}, AudioSession: {
      startAudioSession: async () => native.start?.(), stopAudioSession: async () => native.stop?.(),
    } },
    'livekit-client': { Room, RoomEvent: events, AudioPresets: {} },
    '../room/backgroundAudio': { backgroundAudio: { onTick: () => () => {} } },
    '../services/microphonePermission': { ensureMicrophonePermission: async () => true },
    '../services/supabase': { supabase: { functions: { invoke: async () => {
      await native.token?.();
      return { data: { token: 'test', appId: 'app', uid: 12, identity: 'test', url: 'wss://test.invalid',
        channel: 'room', rtcRole: 'publisher', roomRole: 'speaker', micMuted: false, expiresIn: 60 } };
    } } } },
  };
  const load = id => {
    if (modules[id]) return modules[id];
    const source = fs.readFileSync(path.join(__dirname, '../src/hooks', id + '.ts'), 'utf8');
    const code = ts.transpileModule(source, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    } }).outputText;
    const output = {};
    new Function('exports', 'require', code)(output, load);
    return modules[id] = output;
  };
  const store = load('./useRoomVoiceAudioActive');
  let busy, renderer, voice;
  function Observer() { busy = store.useRoomVoiceAudioActive(); return null; }
  function Engine({ provider }) {
    const useVoice = provider === 'agora' ? load('./useAgoraVoice').useAgoraVoice : load('./useLiveKitVoice').useLiveKitVoice;
    voice = useVoice('room', true, true);
    return null;
  }
  const render = async provider => act(async () => {
    const view = React.createElement(React.Fragment, null,
      React.createElement(Observer), provider && React.createElement(Engine, { provider, key: provider }));
    if (renderer) renderer.update(view); else renderer = create(view);
  });
  await render();
  t.after(() => act(async () => renderer.unmount()));
  return { render, reserve: store.reserveRoomVoiceAudio, get busy() { return busy; }, get voice() { return voice; } };
}

test('only the final engine can clear its reservation, including overlapping retries and repeated cleanup', async t => {
  const r = await setup(t);
  assert.equal(r.busy, false);
  let first, second;
  await act(async () => { first = r.reserve(); second = r.reserve(); });
  await act(async () => { first(); first(); });
  assert.equal(r.busy, true);
  await act(async () => second());
  assert.equal(r.busy, false);
});

test('Agora is busy before authorization, while muted, and until synchronous SDK release', async t => {
  const token = deferred(), calls = [];
  const r = await setup(t, { token: () => token.promise, release: sync => calls.push([sync, r.busy]) });
  await r.render('agora');
  assert.equal(r.busy, true);
  await act(async () => token.resolve());
  assert.equal(r.busy, true);
  await r.render();
  assert.deepEqual(calls, [[true, true]]);
  assert.equal(r.busy, false);
});

test('an unconfirmed native release leaves private audio blocked', async t => {
  const r = await setup(t, { release: () => { throw Error('native teardown failed'); } });
  await r.render('agora');
  await r.render();
  assert.equal(r.busy, true);
});

test('LiveKit leaves during a pending native start, then waits for the late session to end', async t => {
  const start = deferred(), stop = deferred();
  let stops = 0;
  const r = await setup(t, { start: () => start.promise, stop: () => { stops++; return stop.promise; } });
  await r.render('livekit');
  await r.render();
  assert.equal(r.busy, true);
  await act(async () => start.resolve());
  assert.equal(stops, 1);
  assert.equal(r.busy, true);
  await act(async () => stop.resolve());
  assert.equal(r.busy, false);
});

test('a late LiveKit connection is disconnected again while the first native session stop is pending', async t => {
  const connect = deferred(), stop = deferred(), lateDisconnect = deferred();
  let attempts = 0;
  const r = await setup(t, {
    connect: () => connect.promise,
    disconnect: () => ++attempts > 1 ? lateDisconnect.promise : undefined,
    stop: () => stop.promise,
  });
  await r.render('livekit');
  await r.render();
  assert.equal(attempts, 1);
  await act(async () => connect.resolve());
  await act(async () => stop.resolve());
  assert.equal(attempts, 2);
  assert.equal(r.busy, true);
  await act(async () => lateDisconnect.resolve());
  assert.equal(r.busy, false);
});

test('LiveKit waits for disconnect, native session release and a pending microphone enable', async t => {
  const disconnect = deferred(), stop = deferred(), mic = deferred();
  const r = await setup(t, { disconnect: () => disconnect.promise, stop: () => stop.promise, mic: enabled => enabled && mic.promise });
  await r.render('livekit');
  assert.equal(r.voice.joined, true);
  await act(async () => { void r.voice.setMuted(false); });
  await r.render();
  assert.equal(r.busy, true);
  await act(async () => disconnect.resolve());
  assert.equal(r.busy, true);
  await act(async () => stop.resolve());
  assert.equal(r.busy, true);
  await act(async () => mic.resolve());
  assert.equal(r.busy, false);
});
