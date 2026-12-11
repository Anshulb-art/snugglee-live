const { test } = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), ts = require('typescript');
const sdk = require('livekit-server-sdk');
const roomId = '11000000-0000-4000-8000-000000000001';
const userId = '22000000-0000-4000-8000-000000000001';
const secret = 'test-secret-never-for-production-0123456789';
function evaluate(file, resolve, globals = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('module', 'exports', 'require', ...Object.keys(globals), code)(module, module.exports, resolve, ...Object.values(globals));
  return module.exports;
}
function endpoint(options = {}) {
  let handler, updated = false; const calls = [];
  const config = evaluate('supabase/functions/_shared/livekit-config.ts', require);
  const env = { RTC_PROVIDER: 'livekit', LIVEKIT_PILOT_ENABLED: 'true', LIVEKIT_URL: 'wss://voice.example.test',
    LIVEKIT_API_URL: 'https://voice.example.test', LIVEKIT_API_KEY: 'test-key', LIVEKIT_API_SECRET: secret, ...options.env };
  const client = { rpc: async (name, payload) => {
    calls.push([name, payload]);
    if (options.deny || (updated && options.bannedDuringUpdate)) return { error: Error('denied') };
    return { data: { canPublish: options.publish === true && !(updated && options.mutedDuringUpdate), micMuted: options.muted !== false, roomRole: 'listener' } };
  },
    from: () => ({ select() { return this; }, eq() { return this; }, single: async () => ({ data: { public_id: 1001 } }) }) };
  const http = { headers: {}, json: (data, status = 200) => new Response(JSON.stringify(data), { status }), readBody: req => req.json(),
    requestUser: async () => { if (options.unauthorized) throw Error('Sign in to continue'); return { client, user: { id: userId } }; } };
  class RoomServiceClient {
    async updateParticipant(...args) { calls.push(['updateParticipant', ...args]); updated = true; if (options.providerError) throw Error('network failed'); }
    async removeParticipant(...args) { calls.push(['removeParticipant', ...args]); }
  }
  evaluate('supabase/functions/livekit-token/index.ts', id => id.includes('livekit-server-sdk') ? { ...sdk, RoomServiceClient }
    : id.endsWith('http.ts') ? http : id.endsWith('livekit-config.ts') ? config
      : { enforceRoomAudio: async () => ({ pending: options.pending ? 1 : 0 }) }, { Deno: { env: { get: k => env[k] }, serve: fn => { handler = fn; } } });
  return { calls, call: (body, method = 'POST') => handler(new Request('https://example.test/livekit-token', { method,
    ...(method === 'POST' ? { body: JSON.stringify(body) } : {}) })) };
}
test('real JWT binds authenticated public identity and room; forged publisher/data grants are ignored', async () => {
  const e = endpoint(); const response = await e.call({ roomId, userId: 'forged', uid: 9, canPublish: true, canPublishData: true, url: 'wss://attacker.test' });
  assert.equal(response.status, 200); const body = await response.json();
  const claims = await new sdk.TokenVerifier('test-key', secret).verify(body.token);
  assert.equal(claims.sub, userId); assert.equal(JSON.parse(claims.metadata).publicId, 1001);
  assert.equal(claims.video.room, 'snugglee_' + roomId.replaceAll('-', ''));
  assert.equal(claims.video.canPublish, false); assert.equal(claims.video.canPublishData, false);
  assert.deepEqual(claims.video.canPublishSources, ['microphone']);
  assert.ok(claims.exp - claims.nbf <= 60); assert.equal(body.url, 'wss://voice.example.test');
});
test('publisher grant requires current server authorization and an unmuted microphone', async () => {
  for (const muted of [true, false]) {
    const response = await endpoint({ publish: true, muted }).call({ roomId });
    const claims = await new sdk.TokenVerifier('test-key', secret).verify((await response.json()).token);
    assert.equal(claims.video.canPublish, !muted);
  }
});
test('a concurrent moderator mute or ban cannot be overwritten by an earlier token snapshot', async () => {
  const muted = endpoint({ publish: true, muted: false, mutedDuringUpdate: true });
  const response = await muted.call({ roomId });
  assert.equal(response.status, 409); assert.equal((await response.json()).token, undefined);
  assert.equal(muted.calls.filter(c => c[0] === 'updateParticipant').at(-1)[3].permission.canPublish, false);
  const banned = endpoint({ publish: true, muted: false, bannedDuringUpdate: true });
  const denied = await banned.call({ roomId });
  assert.equal(denied.status, 403); assert.equal((await denied.json()).token, undefined);
  assert.ok(banned.calls.some(c => c[0] === 'removeParticipant'));
});
test('token endpoint fails closed on missing configuration, unauthorized membership, pending restrictions and provider errors', async () => {
  for (const [options, body, expected] of [[{ env: { LIVEKIT_PILOT_ENABLED: 'false' } }, { roomId }, 503],
    [{ unauthorized: true }, { roomId }, 401], [{ deny: true }, { roomId }, 403], [{}, { roomId: 'bad' }, 400],
    [{ pending: true }, { roomId }, 503], [{ providerError: true }, { roomId }, 503]]) {
    const response = await endpoint(options).call(body); assert.equal(response.status, expected); assert.equal((await response.json()).token, undefined);
  }
  assert.equal((await endpoint().call({}, 'GET')).status, 405);
});
