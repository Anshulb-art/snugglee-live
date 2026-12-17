const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function runtime({ loseResponse = false, refreshFails = false } = {}) {
  const calls = [], objects = new Set(); let persistedPhoto = null, tree;
  const oldFetch = global.fetch;
  global.fetch = async () => ({ arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer });
  const storage = {
    upload: async (path, _bytes, options) => { objects.add(path); calls.push(['upload', path, options]); return { error: null }; },
    getPublicUrl: path => ({ data: { publicUrl: 'https://media.example/' + path } }),
    remove: async paths => { paths.forEach(path => objects.delete(path)); calls.push(['remove', paths]); },
  };
  const mocks = {
    'react-native': { Image: 'Image', Modal: 'Modal', Text: 'Text', View: 'View' },
    'expo-image-picker': { launchImageLibraryAsync: async () => ({ canceled: false, assets: [{ uri: 'file:///new-photo.jpg', mimeType: 'image/jpeg' }] }) },
    './ScreenKit': { Button: 'Button', Field: 'Field', Notice: 'Notice', Page: 'Page', useScreenStyles:()=>({}) },
    '../services/supabase': { supabase: {
      storage: { from: name => { assert.equal(name, 'room-backgrounds'); return storage; } },
      rpc: async (name, args) => {
        calls.push(['rpc', name, args]); persistedPhoto = args.p_photo;
        if (loseResponse) throw new Error('Response lost after commit');
        return { error: null };
      },
    } },
  };
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync('src/components/RoomEditor.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('module', 'exports', 'require', code)(mod, mod.exports, id => mocks[id] ?? require(id));
  return {
    calls, objects, get persistedPhoto() { return persistedPhoto; },
    async mount() { await act(async () => { tree = create(React.createElement(mod.exports.RoomEditor, {
      visible: true, room: { id: 'room', name: 'Our room', cover_url: 'https://media.example/old.jpg' }, userId: 'host',
      onSaved: async () => { calls.push(['refresh']); if (refreshFails) throw new Error('Refresh failed'); }, onClose: () => calls.push(['close']),
    })); }); },
    async press(title) { await act(async () => tree.root.findAllByType('Button').find(node => node.props.title === title).props.onPress()); },
    get error() { return tree.root.findByType('Notice').props.text; },
    async dispose() { if (tree) await act(async () => tree.unmount()); global.fetch = oldFetch; },
  };
}

for (const options of [{ loseResponse: true }, { refreshFails: true }]) test(`an uploaded room photo survives ${options.loseResponse ? 'a lost save response after commit' : 'a failed refresh after save'}`, async () => {
  const r = runtime(options);
  try {
    await r.mount(); await r.press('Choose room photo'); await r.press('Save room');
    const upload = r.calls.find(row => row[0] === 'upload'); assert.ok(upload);
    assert.match(upload[1], /^host\/room\/cover-\d+\.jpg$/); assert.equal(upload[2].upsert, false);
    assert.equal(r.persistedPhoto, 'https://media.example/' + upload[1]);
    assert.equal(r.objects.has(upload[1]), true, 'the room must still reference an existing object');
    assert.equal(r.calls.some(row => row[0] === 'remove'), false);
    assert.match(r.error, options.loseResponse ? /Response lost/ : /Refresh failed/);
    assert.equal(r.calls.some(row => row[0] === 'close'), false);
  } finally { await r.dispose(); }
});

test('a name-only room edit leaves photo selection unchanged and closes after refresh', async () => {
  const r = runtime();
  try {
    await r.mount(); await r.press('Save room');
    assert.deepEqual(r.calls, [['rpc', 'edit_room', { p_room: 'room', p_name: 'Our room', p_photo: null }], ['refresh'], ['close']]);
    assert.equal(r.error, '');
  } finally { await r.dispose(); }
});
