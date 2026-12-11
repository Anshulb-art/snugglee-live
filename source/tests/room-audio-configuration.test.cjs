const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function evaluate(file, resolve, Deno, log) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function('module', 'exports', 'require', 'Deno', 'console', code)(module, module.exports, resolve, Deno, { info: (...args) => log.push(args) });
  return module.exports;
}

function fixture(configuration = {}, { invalidSession = false, accountStatus = 'active' } = {}) {
  let handler;
  const log = [], enforcement = [], auth = [];
  const Deno = { env: { get: key => configuration[key] }, serve: value => { handler = value; } };
  const http = evaluate('supabase/functions/_shared/http.ts', () => ({
    createClient: () => ({
      auth: { getUser: async () => { auth.push('getUser'); return { data: { user: invalidSession ? null : { id: 'verified-user' } }, error: invalidSession ? Error('invalid session') : null }; } },
      rpc: async (name, args) => { auth.push([name, args]); return { data: { status: accountStatus }, error: null }; },
    }),
  }), Deno, log);
  evaluate('supabase/functions/apply-room-moderation/index.ts', id => id.endsWith('/http.ts') ? http : {
    enforceRoomAudio: async actor => { enforcement.push(actor); return { applied: 1, pending: 0 }; },
  }, Deno, log);
  return { handler, log, enforcement, auth };
}

const core = { SUPABASE_URL: 'https://private-project.example', SUPABASE_ANON_KEY: 'private-anon-marker', SUPABASE_SERVICE_ROLE_KEY: 'private-service-marker' };
const agora = { AGORA_APP_ID: 'private-app-marker', AGORA_CUSTOMER_ID: 'private-customer-marker', AGORA_CUSTOMER_SECRET: 'private-customer-secret-marker' };
const livekit = { RTC_PROVIDER: 'livekit', LIVEKIT_PILOT_ENABLED: 'true', LIVEKIT_URL: 'wss://private-voice.example', LIVEKIT_API_URL: 'https://private-api.example', LIVEKIT_API_KEY: 'private-livekit-key-marker', LIVEKIT_API_SECRET: 'private-livekit-secret-marker' };
function assertNoConfigurationValues(log, configuration) {
  const serialized = JSON.stringify(log);
  for (const [name, value] of Object.entries(configuration)) {
    if (['RTC_PROVIDER', 'LIVEKIT_PILOT_ENABLED'].includes(name)) continue;
    assert.equal(serialized.includes(value), false, `${name} value must never appear in the startup log`);
  }
}

test('default Agora startup logs only provider, missing names and a presence boolean', () => {
  const complete = fixture({ ...core, ...agora });
  assert.deepEqual(complete.log, [['room_audio_configuration', { provider: 'agora', missing: [], ready: true }]]);
  assertNoConfigurationValues(complete.log, { ...core, ...agora });
  const incomplete = fixture({ ...core, ...agora, AGORA_CUSTOMER_SECRET: '  ' });
  assert.deepEqual(incomplete.log, [['room_audio_configuration', { provider: 'agora', missing: ['AGORA_CUSTOMER_SECRET'], ready: false }]]);
  assertNoConfigurationValues(incomplete.log, { ...core, ...agora });
});

test('conditional LiveKit startup inventories its own required names without revealing values', () => {
  const configuration = { ...core, ...livekit };
  const complete = fixture(configuration);
  assert.deepEqual(complete.log, [['room_audio_configuration', { provider: 'livekit', missing: [], ready: true }]]);
  assertNoConfigurationValues(complete.log, configuration);
  const incomplete = fixture({ ...configuration, LIVEKIT_API_SECRET: undefined });
  assert.deepEqual(incomplete.log, [['room_audio_configuration', { provider: 'livekit', missing: ['LIVEKIT_API_SECRET'], ready: false }]]);
  assertNoConfigurationValues(incomplete.log, configuration);
});

test('startup diagnostics do not authorize absent or invalid sessions or restricted accounts', async () => {
  for (const options of [{}, { invalidSession: true }, { accountStatus: 'restricted' }]) {
    const current = fixture({ ...core, ...agora }, options);
    const headers = Object.keys(options).length ? { Authorization: 'Bearer test-session' } : {};
    const response = await current.handler(new Request('https://edge.example', { method: 'POST', headers }));
    assert.equal(response.status, 503);
    assert.equal(current.enforcement.length, 0);
    assert.deepEqual(await response.json(), { error: 'Room audio enforcement could not be completed' });
    assertNoConfigurationValues(current.log, { ...core, ...agora });
  }
});

test('valid user work uses verified identity and worker work requires the exact configured secret', async () => {
  const user = fixture({ ...core, ...agora });
  const response = await user.handler(new Request('https://edge.example', { method: 'POST', headers: { Authorization: 'Bearer test-session', 'Content-Type': 'application/json' }, body: JSON.stringify({ p_actor: null, p_user: 'forged-user' }) }));
  assert.equal(response.status, 200);
  assert.deepEqual(user.enforcement, ['verified-user']);
  assert.deepEqual(user.auth, ['getUser', ['release_action', { p_action: 'account_status', p_payload: {} }]]);
  const workerConfiguration = { ...core, ...agora, ROOM_AUDIO_WORKER_SECRET: 'private-worker-marker' };
  const wrong = fixture(workerConfiguration);
  assert.equal((await wrong.handler(new Request('https://edge.example', { method: 'POST', headers: { 'x-room-worker-secret': 'wrong' } }))).status, 503);
  assert.equal(wrong.enforcement.length, 0);
  const worker = fixture(workerConfiguration);
  assert.equal((await worker.handler(new Request('https://edge.example', { method: 'POST', headers: { 'x-room-worker-secret': workerConfiguration.ROOM_AUDIO_WORKER_SECRET } }))).status, 200);
  assert.deepEqual(worker.enforcement, [null]);
  assert.equal(worker.auth.length, 0);
  assertNoConfigurationValues(worker.log, workerConfiguration);
});
