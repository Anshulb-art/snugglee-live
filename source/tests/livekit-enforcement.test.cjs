const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript');
function evaluate(file, resolve, Deno) {
  const module = { exports: {} }, code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('module', 'exports', 'require', 'Deno', code)(module, module.exports, resolve, Deno); return module.exports;
}
function runtime(options = {}) {
  const calls = [], completed = [];
  const env = { RTC_PROVIDER: 'livekit', LIVEKIT_PILOT_ENABLED: 'true', LIVEKIT_URL: 'wss://voice.test', LIVEKIT_API_URL: 'https://voice.test', LIVEKIT_API_KEY: 'test', LIVEKIT_API_SECRET: 'x'.repeat(40) };
  class Service {
    async removeParticipant(...args) { calls.push(['remove', ...args]); if (options.notFound) throw { code: 'not_found' }; }
    async updateParticipant(...args) { calls.push(['update', ...args]); if (options.failed) throw Error('network failed'); }
    async getParticipant() { return { tracks: [{ source: 2, sid: 'microphone' }, { source: 1, sid: 'camera' }] }; }
    async mutePublishedTrack(...args) { calls.push(['mute', ...args]); }
  }
  const config = evaluate('supabase/functions/_shared/livekit-config.ts', require);
  const mod = evaluate('supabase/functions/_shared/livekit-enforcement.ts', id => id.endsWith('livekit-config.ts') ? config : { RoomServiceClient: Service, TrackSource: { MICROPHONE: 2 } }, { env: { get: key => env[key] } });
  return { calls, completed, run: job => mod.enforceLiveKitJobs({ rpc: async (name, payload) => { completed.push([name, payload]); return {}; } },
    [{ room_id: '11000000-0000-4000-8000-000000000001', uid: 1001, user_id: 'u', version: 2, lease_token: 'lease', ...job }]) };
}
test('moderator mute revokes server publishing and mutes an existing microphone track', async () => {
  const r = runtime(); assert.equal(await r.run({ block_publish: true }), 1);
  assert.equal(r.calls[0][3].permission.canPublish, false); assert.equal(r.calls[0][3].permission.canPublishData, false);
  assert.deepEqual(r.calls[1].slice(2), ['u', 'microphone', true]);
  assert.equal(r.completed[0][1].p_success, true); assert.equal(r.completed[0][1].p_version, 2);
});
test('bans remove participants; missing participants are harmless; network failures remain retryable', async () => {
  const banned = runtime(); await banned.run({ block_join: true }); assert.equal(banned.calls[0][0], 'remove');
  const absent = runtime({ notFound: true }); assert.equal(await absent.run({ block_join: true }), 1);
  const failed = runtime({ failed: true }); assert.equal(await failed.run({ block_publish: true }), 0);
  assert.equal(failed.completed[0][1].p_success, false);
});
