const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), ts = require('typescript');
function load(file) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('module', 'exports', 'require', code)(module, module.exports, require);
  return module.exports;
}
const { allocateSettledRevenue } = load('shared/settlement.ts');
const { acquireLiveKitAudio } = load('src/services/livekitAudioLease.ts');
const { createEntranceQueue } = require('../src/components/entranceQueue.js');
const { liveKitConfiguration, liveKitRoomName } = load('supabase/functions/_shared/livekit-config.ts');
const { liveKitPublicId } = load('src/services/livekitIdentity.ts');

test('settled host/agency allocations conserve every cent and exclude fees and refunds', () => {
  const result = allocateSettledRevenue({ netCollectedMinor: 10000, refundedMinor: 1000, paymentCostMinor: 1500,
    hostBasisPoints: 3000, agencyBasisPoints: 500, cashBacked: true, currency: 'EUR' });
  assert.deepEqual(result, { currency: 'EUR', eligibleMinor: 7500, hostMinor: 2250, agencyMinor: 375, platformMinor: 4875 });
  for (let amount = 0; amount < 10000; amount += 7) {
    const r = allocateSettledRevenue({ netCollectedMinor: amount, refundedMinor: 0, paymentCostMinor: 0,
      hostBasisPoints: 3333, agencyBasisPoints: 3333, cashBacked: true, currency: 'USD' });
    assert.equal(r.hostMinor + r.agencyMinor + r.platformMinor, amount);
  }
});
test('unfunded, malformed, overallocated and loss-making settlements cannot create earnings', () => {
  const base = { netCollectedMinor: 100, refundedMinor: 0, paymentCostMinor: 0, hostBasisPoints: 3000, agencyBasisPoints: 500, cashBacked: true, currency: 'EUR' };
  for (const patch of [{ cashBacked: false }, { netCollectedMinor: -1 }, { netCollectedMinor: 1.5 }, { netCollectedMinor: Number.MAX_SAFE_INTEGER + 1 },
    { hostBasisPoints: 9501, agencyBasisPoints: 500 }, { refundedMinor: 101 }, { currency: 'eur' }, { hostBasisPoints: NaN }])
    assert.throws(() => allocateSettledRevenue({ ...base, ...patch }));
});
test('native audio leases prevent late teardown from stopping another room', async () => {
  const calls = [], start = async () => calls.push('start'), stop = async () => calls.push('stop');
  const a = await acquireLiveKitAudio(start, stop), b = await acquireLiveKitAudio(start, stop);
  await a(); assert.deepEqual(calls, ['start']); await a(); assert.deepEqual(calls, ['start']);
  await b(); assert.deepEqual(calls, ['start', 'stop']);
  await assert.rejects(() => acquireLiveKitAudio(async () => { throw Error('native failed'); }, stop));
  const c = await acquireLiveKitAudio(start, stop); await c(); assert.deepEqual(calls, ['start', 'stop', 'start', 'stop']);
});
test('long-running entrance rooms bound deduplication while preserving active and pending effects', () => {
  const queue = createEntranceQueue(2, 5);
  queue.enqueue('active', 'a'); queue.next();
  for (let i = 0; i < 10000; i++) {
    if (queue.enqueue(String(i), i)) {
      queue.finish('active'); const current = queue.next(); if (current) queue.finish(current.id);
    }
    assert.ok(queue.historySize <= 5);
  }
  assert.throws(() => createEntranceQueue(0)); assert.throws(() => createEntranceQueue(2, 2));
});
test('self-hosted voice requires an explicit pilot switch, secure origins and server secrets', () => {
  const env = { RTC_PROVIDER: 'livekit', LIVEKIT_PILOT_ENABLED: 'true', LIVEKIT_URL: 'wss://voice.example.test', LIVEKIT_API_URL: 'https://voice.example.test', LIVEKIT_API_KEY: 'test-key', LIVEKIT_API_SECRET: 'x'.repeat(40) };
  assert.equal(liveKitConfiguration(k => env[k]).url, env.LIVEKIT_URL);
  for (const patch of [{ RTC_PROVIDER: 'agora' }, { LIVEKIT_PILOT_ENABLED: 'false' }, { LIVEKIT_URL: 'ws://voice.example.test' },
    { LIVEKIT_URL: 'wss://user:password@voice.example.test' }, { LIVEKIT_API_URL: 'https://voice.example.test?key=x' }, { LIVEKIT_API_SECRET: 'short' }])
    assert.throws(() => liveKitConfiguration(k => ({ ...env, ...patch })[k]));
  assert.equal(liveKitRoomName('11000000-0000-4000-8000-000000000001'), 'snugglee_11000000000040008000000000000001');
  assert.throws(() => liveKitRoomName('../../another-room'));
});
test('speaker display mapping uses server metadata without substituting public IDs for authorization identities', () => {
  assert.equal(liveKitPublicId({ identity: 'stable-auth-uuid', metadata: '{"publicId":1001}' }), 1001);
  for (const metadata of [undefined, '{', 'null', '{}', '{"publicId":"1001"}', '{"publicId":0}', '{"publicId":4294967296}'])
    assert.equal(liveKitPublicId({ identity: '1001', metadata }), null);
});
