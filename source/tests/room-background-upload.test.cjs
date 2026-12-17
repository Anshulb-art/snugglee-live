const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 1, 2, 3]);
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
async function flush() { for (let index = 0; index < 12; index++) await Promise.resolve(); }
function runtime(options = {}) {
  const events = [], cache = new Map();
  const state = { asset: null, upload: null };
  const uuid = '550e8400-e29b-41d4-a716-446655440000';
  const storage = {
    async upload(objectPath, bytes, configuration) {
      events.push('upload'); state.upload = { objectPath, bytes, configuration };
      if (options.uploadHeld) await options.uploadHeld.promise;
      return { error: options.uploadError ?? null };
    },
    getPublicUrl(objectPath) {
      events.push('public-url');
      return { data: { publicUrl: `https://cdn.example.invalid/storage/v1/object/public/room-backgrounds/${objectPath}` } };
    },
    async remove() { events.push('remove'); return { error: null }; },
  };
  const mocks = {
    'expo-asset': { Asset: { fromModule(source) {
      events.push('asset'); state.asset = source;
      return { localUri: options.missingUri ? null : 'file:///cached-room.png', uri: options.missingUri ? null : 'https://assets.example.invalid/room.png',
        async downloadAsync() { events.push('download'); if (options.downloadError) throw Error('Scene download failed'); } };
    } } },
    'expo-crypto': { randomUUID: () => uuid },
    './supabase': { supabase: {
      rpc(name,payload){ assert.equal(name,'set_live_room_theme'); events.push('theme-rpc');state.params=payload;
        return {abortSignal:async()=>({data:payload.p_theme,error:options.rpcError})}; },
      from() { throw Error('A room background must use the existing host RPC callback, not a direct table write'); },
      storage: { from(bucket) { events.push(`bucket:${bucket}`); assert.equal(bucket, 'room-backgrounds'); return storage; } },
    } },
  };
  async function fetchScene(uri) {
    events.push('fetch'); assert.equal(uri, 'file:///cached-room.png');
    if (options.fetchError) throw Error('Scene read failed');
    return { ok: !options.badStatus, arrayBuffer: async () => {
      events.push('bytes');
      return options.bytes ?? png.slice().buffer;
    } };
  }
  function load(relative) {
    const filename = path.resolve(relative);
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} }; cache.set(filename, module);
    const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    new Function('module', 'exports', 'require', 'fetch', code)(module, module.exports, id => {
      if (Object.hasOwn(mocks, id)) return mocks[id];
      if (id.startsWith('.')) {
        const candidate = path.resolve(path.dirname(filename), id);
        if (/\.png$/.test(candidate)) { assert.ok(fs.existsSync(candidate)); return `asset:${candidate}`; }
        for (const suffix of ['', '.ts', '.tsx', '.js']) {
          if (fs.existsSync(candidate + suffix) && fs.statSync(candidate + suffix).isFile()) return load(candidate + suffix);
        }
      }
      return require(id);
    }, fetchScene);
    return module.exports;
  }
  const service = load('src/services/roomBackgrounds.ts');
  const themes = load('src/room/roomThemes.ts');
  async function persist(url) {
    events.push('persist');
    if (options.persistHeld) await options.persistHeld.promise;
    if (options.persistError) throw Error('Host setting denied or timed out');
    state.savedUrl = url;
  }
  const run = (args = {}) => service.uploadBuiltInRoomBackground({ roomId: 'room-1', userId: 'host-1', themeKey: 'aurora', persist, ...args });
  const save=()=>service.saveBuiltInRoomBackground({ roomId:'room-1',userId:'host-1',themeKey:'library',persist });
  return { run,save, events, state, themes };
}

test('built-in scene upload preserves bytes and awaits the host setting commit before reporting success', async () => {
  const uploadHeld = deferred(), persistHeld = deferred();
  const r = runtime({ uploadHeld, persistHeld }); let settled = false;
  const result = r.run().then(url => { settled = true; return url; });
  await flush();
  assert.deepEqual(r.events, ['asset', 'download', 'fetch', 'bytes', 'bucket:room-backgrounds', 'upload']);
  assert.equal(settled, false); assert.equal(r.state.savedUrl, undefined);
  assert.deepEqual(Buffer.from(r.state.upload.bytes), Buffer.from(png));
  assert.match(r.state.upload.objectPath, /^host-1\/room-1\/builtin-v1-aurora-[a-z0-9-]+\.png$/);
  assert.equal(r.state.upload.configuration.contentType, 'image/png');
  assert.equal(r.state.upload.configuration.upsert, false, 'a selected background cannot overwrite an existing room object');
  uploadHeld.resolve(); await flush();
  assert.deepEqual(r.events.slice(-2), ['public-url', 'persist']);
  assert.equal(settled, false, 'storage upload alone is not a successful room change');
  persistHeld.resolve();
  const url = await result;
  assert.equal(url, r.state.savedUrl);
  assert.equal(r.themes.getRoomThemeKey('midnight', url), 'aurora');
});

test('all 24 background uploads round-trip their selected mood through the shared room URL field', async () => {
  const r = runtime(), sources = new Set();
  for (const theme of r.themes.LIVE_THEMES) {
    const url = await r.run({ themeKey: theme.key });
    sources.add(r.state.asset);
    assert.equal(r.themes.getRoomThemeKey('midnight', url), theme.key);
    assert.equal(r.state.savedUrl, url);
  }
  assert.equal(sources.size, 11, 'all eleven authored scene families are reachable');
});

test('invalid room access, unknown moods, missing files and unreadable or oversized scenes never upload or mutate the room', async () => {
  for (const args of [{ themeKey: 'unknown' }, { roomId: '../another-room' }, { userId: 'host/another-user' }]) {
    const r = runtime();
    await assert.rejects(r.run(args));
    assert.deepEqual(r.events, []);
  }
  for (const options of [{ missingUri: true }, { downloadError: true }, { fetchError: true }, { badStatus: true }, { bytes: new ArrayBuffer(0) }, { bytes: new ArrayBuffer(6 * 1024 * 1024 + 1) }]) {
    const r = runtime(options);
    await assert.rejects(r.run());
    assert.ok(!r.events.includes('upload'), JSON.stringify(options));
    assert.ok(!r.events.includes('persist'), 'invalid scene cannot become a committed room setting');
  }
});

test('storage policy rejection leaves the current room setting untouched', async () => {
  const rejection = new Error('Storage policy rejected upload'), r = runtime({ uploadError: rejection });
  await assert.rejects(r.run(), rejection);
  assert.ok(r.events.includes('upload'));
  assert.ok(!r.events.includes('public-url'));
  assert.ok(!r.events.includes('persist'));
  assert.equal(r.state.savedUrl, undefined);
});

test('a failed or ambiguous host commit is reported and never deletes an image the server may have already committed', async () => {
  const r = runtime({ persistError: true });
  await assert.rejects(r.run(), /Host setting denied or timed out/);
  assert.deepEqual(r.events.slice(-2), ['public-url', 'persist']);
  assert.equal(r.events.includes('remove'), false);
  assert.equal(r.state.savedUrl, undefined);
});

test('Presets need just one RPC. Only a missing endpoint on old servers falls back to uploading.',async()=>{
 const r=runtime();await r.save();
 assert.deepEqual(r.events,['theme-rpc']);
 assert.deepEqual(r.state.params,{p_room:'room-1',p_theme:'library'});
 const old=runtime({rpcError:{code:'PGRST202'}}); await old.save();
 assert.ok(old.events.includes('upload'));assert.ok(old.events.includes('persist'));
 for(const code of ['42501','PGRST301','57014']){
   const denied=runtime({rpcError:{code}});await assert.rejects(denied.save);assert.deepEqual(denied.events,['theme-rpc']);
 }
});
