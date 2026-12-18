const { test } = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), ts = require('typescript'), { EventEmitter } = require('node:events');
const React = require('react'), { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
function runtime(options = {}) {
  const calls = [], timers = new Map(), intervals = new Map(), instances = [];
  let value, renderer, nextId = 0, publish = options.publish ?? false, serverMuted = !publish;
  const events = { ActiveSpeakersChanged: 'speakers', ParticipantConnected: 'joined', ParticipantDisconnected: 'left', TrackPublished: 'track', Reconnecting: 'reconnecting', Reconnected: 'reconnected', Disconnected: 'disconnected', ConnectionQualityChanged: 'quality' };
  class Room extends EventEmitter {
    constructor() { super(); instances.push(this); this.state = 'disconnected'; this.remoteParticipants = new Map(); this.localParticipant = {
      audioTrackPublications: new Map([['mic', { track: { stop: () => calls.push(['stop-track']) } }]]),
      setMicrophoneEnabled: async enabled => { calls.push(['microphone', enabled]); await options.microphone?.(enabled); },
    }; }
    async connect(...args) { calls.push(['connect', ...args]); this.state = 'connected'; }
    async disconnect() { calls.push(['disconnect']); this.state = 'disconnected'; this.emit('disconnected'); }
  }
  const native = { registerGlobals: () => calls.push(['globals']), AudioSession: {
    startAudioSession: async () => calls.push(['audio-start']), stopAudioSession: async () => calls.push(['audio-stop']),
    getAudioOutputs: async () => options.ios ? ['default', 'force_speaker'] : ['speaker', 'earpiece'],
    selectAudioOutput: async route => calls.push(['route', route]),
  } };
  const load = file => {
    const m = { exports: {} }, code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    new Function('module', 'exports', 'require', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', code)(m, m.exports, id => {
      if (id === 'react') return React;
      if (id === './usePersonalRoomMutes') return load('src/hooks/usePersonalRoomMutes.ts');
      if (id === './useRoomVoiceAudioActive') return load('src/hooks/useRoomVoiceAudioActive.ts');
      if (id === 'react-native') return { Platform: { OS: options.ios ? 'ios' : 'android' } };
      if (id === '@livekit/react-native') return native;
      if (id === 'livekit-client') return { Room, RoomEvent: events, AudioPresets: { speech: {} }, ConnectionQuality: {} };
      if (id.endsWith('livekitAudioLease')) return load('src/services/livekitAudioLease.ts');
      if (id.endsWith('livekitIdentity')) return load('src/services/livekitIdentity.ts');
      if (id.endsWith('microphonePermission')) return { ensureMicrophonePermission: async () => { calls.push(['permission']); if (options.permission) return options.permission(); return !options.denyPermission; } };
      if (id.endsWith('/supabase')) return { supabase: { functions: { invoke: async () => {
        calls.push(['authorization']); if (options.authorization) await options.authorization();
        return { data: { token: 'scoped', url: 'wss://voice.test', channel: 'room', uid: 1001, identity: 'stable-user-id', rtcRole: publish ? 'publisher' : 'subscriber', roomRole: 'speaker', micMuted: serverMuted, expiresIn: 60 } };
      } } } };
      throw Error(id);
    }, (fn, ms) => { timers.set(++nextId, { fn, ms }); return nextId; }, id => timers.delete(id), fn => { intervals.set(++nextId, fn); return nextId; }, id => intervals.delete(id));
    return m.exports;
  };
  const hook = load('src/hooks/useLiveKitVoice.ts').useLiveKitVoice;
  function Host(props) { value = hook('room-id', props.ready ?? true, props.muted ?? true); return null; }
  return { calls, instances, get value() { return value; },
    get deadlineCount() { return timers.size; },
    renew: async () => act(async () => { for (const fn of intervals.values()) await fn(); }),
    mount: async props => act(async () => { renderer = create(React.createElement(Host, props)); }),
    action: async (name, arg) => act(async () => value[name](arg)),
    allow: () => { publish=true; serverMuted=false; },
    restrict: async () => act(async () => { publish = false; serverMuted = true; await value.refreshRole(); }),
    expire: async () => act(async () => { for (const { fn, ms } of timers.values()) if (ms === 58000) fn(); }),
    unmount: async () => act(async () => renderer.unmount()),
  };
}
test('LiveKit listeners connect without microphone permission and cannot self-promote', async () => {
  const r = runtime(); await r.mount(); assert.equal(r.value.joined, true);
  assert.equal(r.calls.some(c => c[0] === 'permission'), false);
  await r.action('setMuted', false); assert.equal(r.calls.some(c => c[0] === 'microphone' && c[1]), false);
  await r.unmount(); assert.ok(r.calls.some(c => c[0] === 'audio-stop'));
});
test('LiveKit publisher requires microphone permission; server restriction and expiry close capture', async () => {
  const r = runtime({ publish: true }); await r.mount({ muted: false });
  assert.ok(r.calls.some(c => c[0] === 'microphone' && c[1]));
  await r.restrict(); assert.equal(r.value.muted, true); assert.equal(r.value.isPublisher, false);
  await r.expire(); assert.equal(r.value.joined, false); assert.ok(r.calls.some(c => c[0] === 'stop-track'));
  await r.unmount();
});
test('denying microphone permission preserves listener audio and avoids repeated permission prompts', async () => {
  const r = runtime({ publish: true, denyPermission: true }); await r.mount({ muted: false });
  assert.equal(r.value.joined, true); assert.equal(r.value.muted, true);
  assert.match(r.value.error, /permission/);
  const prompts = r.calls.filter(c => c[0] === 'permission').length;
  await r.renew();
  assert.equal(r.calls.filter(c => c[0] === 'permission').length, prompts);
  assert.equal(r.calls.some(c => c[0] === 'microphone' && c[1]), false);
  await r.unmount();
});
test('a late authorization response never starts native audio after leaving', async () => {
  let resolve; const pending = new Promise(done => { resolve = done; });
  const r = runtime({ authorization: () => pending }); await r.mount(); await r.unmount(); await act(async () => resolve());
  assert.equal(r.instances.length, 0); assert.equal(r.calls.some(c => c[0] === 'audio-start'), false);
});
test('a late microphone permission result cannot reactivate an exited room', async () => {
  let resolve; const pending = new Promise(done => { resolve = done; });
  const r = runtime({ publish: true, permission: () => pending }); await r.mount({ muted: false }); await r.unmount();
  await act(async () => resolve(true)); assert.equal(r.calls.some(c => c[0] === 'microphone' && c[1]), false);
  assert.equal(r.deadlineCount, 0);
});
test('authorization can expire during a permission prompt without later enabling capture', async () => {
  let resolve; const pending = new Promise(done => { resolve = done; });
  const r = runtime({ publish: true, permission: () => pending }); await r.mount({ muted: false });
  await r.expire(); await act(async () => resolve(true));
  assert.equal(r.value.joined, false); assert.equal(r.value.joining, false);
  assert.equal(r.calls.some(c => c[0] === 'microphone' && c[1]), false);
  await r.unmount();
});
test('a newer mute cancels a pending permission request and remains muted across renewal', async () => {
  let resolve; const pending = new Promise(done => { resolve = done; });
  const r = runtime({ publish: true, permission: () => pending }); await r.mount({ muted: false });
  await r.action('setMuted', true); await act(async () => resolve(true)); await r.renew();
  assert.equal(r.calls.some(c => c[0] === 'microphone' && c[1]), false);
  assert.equal(r.value.muted, true); await r.unmount();
});
test('a mute finishes after an in-flight native enable and restores capture safety', async () => {
  let resolve; const pending = new Promise(done => { resolve = done; });
  const r = runtime({ publish: true, microphone: enabled => enabled ? pending : undefined });
  await r.mount({ muted: false });
  assert.ok(r.calls.some(c => c[0] === 'microphone' && c[1]));
  let mute;
  await act(async () => { mute = r.value.setMuted(true); });
  await act(async () => { resolve(); await mute; });
  assert.equal(r.calls.filter(c => c[0] === 'microphone').at(-1)[1], false);
  assert.equal(r.value.muted, true); await r.unmount();
});
test('iPhone speaker control uses the SDK force-speaker/default routes', async () => {
  const r = runtime({ ios: true }); await r.mount(); await r.action('setSpeakerphone', true); await r.action('setSpeakerphone', false);
  assert.deepEqual(r.calls.filter(c => c[0] === 'route'), [['route', 'force_speaker'], ['route', 'default']]); await r.unmount();
});

test('Personal mute follows the stable identity through published tracks, listening changes and reconnects', async () => {
  const r = runtime();
  await r.mount();
  const room = r.instances[0], calls = [];
  const participant = identity => {
    const track = {kind:'audio', setSubscribed: value => calls.push([identity, value])};
    const member = { identity, audioTrackPublications:new Map([['mic',track]]) };
    room.remoteParticipants.set(identity,member);
    return member;
  };
  try {
    const a=participant('first'), b=participant('second');
    await act(() => r.value.setPersonMuted('first', 1801, true));
    assert.deepEqual(calls,[['first',false]]);
    room.emit('track', a.audioTrackPublications.get('mic'),a);
    room.emit('track', b.audioTrackPublications.get('mic'),b);
    assert.deepEqual(calls.slice(-2),[['first',false],['second',true]]);
    await r.action('setListening',false);
    await r.action('setListening',true);
    assert.deepEqual(calls.slice(-2),[['first',false],['second',true]]);
    await act(async()=>room.emit('reconnected'));
    assert.deepEqual(calls.slice(-2),[['first',false],['second',true]]);
    await r.action('setListening',false);
    await act(()=>r.value.setPersonMuted('first',1801,false));
    assert.deepEqual(calls.at(-1),['first',false]);
    await r.action('setListening',true);
    assert.deepEqual(calls.slice(-2),[['first',true],['second',true]]);
    await act(()=>r.value.setPersonMuted('new-speaker',1810,true));
    const c=participant('new-speaker');
    room.emit('track', c.audioTrackPublications.get('mic'),c);
    assert.deepEqual(calls.at(-1),['new-speaker',false]);
    assert.equal(r.value.muted,true);
  } finally { await r.unmount(); }
});

test('A seated listener waits for a new grant after an overlapping token request; a moderation release cannot unmute',async()=>{
  let release,requests=0;
  const r=runtime({authorization:async()=>{
    requests++;
    if(requests===2)await new Promise(resolve=>{release=resolve;});
  }});
  try{
    await r.mount();
    let pending,grant;
    await act(async()=>{pending=r.value.refreshRole();grant=r.value.refreshAfterMicChange();});
    assert.equal(requests,2);
    r.allow();
    await act(async()=>{release();await pending;await grant;});
    assert.equal(requests,3);
    assert.equal(r.value.muted,true);
    assert.ok(!r.calls.some(c=>c[0]==="microphone"&&c[1]));
    await r.action("setMuted",false);
    assert.equal(r.value.muted,false);
    await r.restrict();assert.equal(r.value.muted,true);
    r.allow();await r.renew();
    assert.equal(r.value.muted,true);
    assert.equal(r.calls.filter(c=>c[0]==="microphone"&&c[1]).length,1);
  }finally{await r.unmount();}
});

test('A failed native mute stops all local tracks and disconnects audio',async()=>{
  let failed=false;
  const r = runtime({publish:true,microphone:async enabled=>{
    if(!enabled&&failed)throw Error('native mute failed');
  }});
  try {
    await r.mount({muted:false});
    assert.equal(r.value.muted,false);
    failed=true;
    await r.action('setMuted',true);
    assert.ok(r.calls.some(c=>c[0]==='stop-track'));
    assert.ok(r.calls.some(c=>c[0]==='disconnect'));
    assert.equal(r.value.muted,true);
    assert.equal(r.value.joined,false);
  } finally {await r.unmount();}
});
