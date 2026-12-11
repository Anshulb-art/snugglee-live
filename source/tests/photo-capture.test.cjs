const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const React = require('react'), { act, create } = require('react-test-renderer');
const { createPhotoCaptureGuard } = require('../src/components/photoCaptureGuard');
global.IS_REACT_ACT_ENVIRONMENT = true;
global.requestAnimationFrame = callback => setImmediate(() => callback(0));
function deferred() { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; }
const settle = () => new Promise(resolve => setImmediate(resolve));
function adapter(options = {}) {
  const calls = [], tags = new Set();
  const module = {
    isAvailableAsync: async () => { calls.push(['available']); return options.available !== false; },
    preventScreenCaptureAsync: async key => { calls.push(['prevent', key]); if (options.prevent) await options.prevent(); tags.add(key); },
    allowScreenCaptureAsync: async key => { calls.push(['allow', key]); tags.delete(key); if (options.allow) await options.allow(); },
    enableAppSwitcherProtectionAsync: async () => { calls.push(['blur']); if (options.blur) await options.blur(); },
    disableAppSwitcherProtectionAsync: async () => { calls.push(['unblur']); },
    requestPermissionsAsync: () => { throw new Error('Permission request must never occur'); },
  };
  return { calls, tags, module };
}
test('close during activation waits for hidden pixels and serializes cleanup before a second opening', async () => {
  const pending = deferred(), hidden = deferred(), a = adapter({ prevent: () => pending.promise });
  const guard = createPhotoCaptureGuard({ loadModule: () => a.module, platform: 'android', afterHidden: () => hidden.promise });
  const first = guard.acquire(); await settle();
  const closing = first.release(); const second = guard.acquire();
  assert.equal(first.release(), closing, 'cleanup is idempotent');
  pending.resolve(); await first.ready; await settle();
  assert.equal(a.calls.filter(c => c[0] === 'prevent').length, 1);
  assert.equal(a.calls.filter(c => c[0] === 'allow').length, 0);
  hidden.resolve(); await closing; await second.ready;
  assert.deepEqual(a.calls.map(c => c[0]), ['available', 'prevent', 'allow', 'available', 'prevent']);
  assert.equal(a.tags.size, 1); await second.release(); assert.equal(a.tags.size, 0);
});
test('overlapping iOS owners preserve protection until all leases release', async () => {
  const a = adapter(), guard = createPhotoCaptureGuard({ loadModule: () => a.module, platform: 'ios' });
  const first = guard.acquire(), second = guard.acquire(); await Promise.all([first.ready, second.ready]);
  assert.equal(a.calls.filter(c => c[0] === 'blur').length, 1);
  await first.release(); assert.equal(a.tags.size, 1); assert.equal(a.calls.some(c => c[0] === 'unblur'), false);
  await second.release(); assert.equal(a.tags.size, 0); assert.deepEqual(a.calls.slice(-2).map(c => c[0]), ['unblur', 'allow']);
});
test('failed native activation remains hidden and retries without poisoning the operation queue', async () => {
  let attempts = 0;
  const a = adapter({ blur: async () => { if (++attempts === 1) throw Error('No visible key window'); } });
  const guard = createPhotoCaptureGuard({ loadModule: () => a.module, platform: 'ios' });
  const failed = guard.acquire(); await assert.rejects(failed.ready); await failed.release(); assert.equal(a.tags.size, 0);
  const next = guard.acquire(); await next.ready; assert.equal(a.tags.size, 1); await next.release();
});
test('unsupported browsers and missing modules fail closed without requesting permissions', async () => {
  const a = adapter({ available: false });
  const browser = createPhotoCaptureGuard({ loadModule: () => { throw Error('should not import'); }, platform: 'web' }).acquire();
  await assert.rejects(browser.ready, /Android or iPhone/); await browser.release();
  const missing = createPhotoCaptureGuard({ loadModule: () => a.module, platform: 'android' }).acquire();
  await assert.rejects(missing.ready, /latest app/); await missing.release(); assert.deepEqual(a.calls, [['available']]);
});
function runtime(options = {}) {
  const a = adapter(options), stateListeners = new Set(), backListeners = new Set();
  const native = {
    View: 'View', Image: 'Image', Text: 'Text', Pressable: 'Button', ScrollView: 'Scroll', ActivityIndicator: 'Spinner',
    Modal: ({ visible, children }) => visible ? React.createElement('Modal', null, children) : null,
    Platform: { OS: options.platform || 'android' }, StyleSheet: { create: value => value },
    useWindowDimensions: () => ({ width: 390, height: 844 }),
    AppState: { currentState: 'active', addEventListener: (_, callback) => { stateListeners.add(callback); return { remove: () => stateListeners.delete(callback) }; } },
    BackHandler: { addEventListener: (_, callback) => { backListeners.add(callback); return { remove: () => backListeners.delete(callback) }; } },
  };
  const file = path.join(__dirname, '../src/components/PhotoLightbox.tsx');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const mod = { exports: {} }, icons = new Proxy({}, { get: (_, name) => name });
  const req = id => id === 'react-native' ? native : id === 'expo-screen-capture' ? a.module : id === 'react-native-safe-area-context' ? { useSafeAreaInsets: () => ({ top: 47, bottom: 34 }) } : id === 'lucide-react-native' ? icons : id === './photoCaptureGuard' ? { createPhotoCaptureGuard } : require(id);
  new Function('require', 'module', 'exports', code)(req, mod, mod.exports);
  return { ...a, ...mod.exports, stateListeners, backListeners };
}
function content(tree) { return JSON.stringify(tree.toJSON()); }
test('protected pixels are never mounted before native activation; root-host photo uses no Modal window', async () => {
  const gate = deferred(), r = runtime({ prevent: () => gate.promise }); let tree;
  await act(async () => { tree = create(React.createElement(r.PhotoViewerProvider, { identityKey: 'a' }, React.createElement(r.PhotoLightbox, { uri: 'secret.jpg', protectCapture: true, onClose() {} }))); });
  assert.equal(tree.root.findAllByType('Image').length, 0); assert.equal(tree.root.findAllByType('Modal').length, 0);
  await act(async () => { gate.resolve(); await settle(); });
  assert.equal(tree.root.findByType('Image').props.source.uri, 'secret.jpg');
  assert.equal(tree.root.findAllByType('Modal').length, 0);
  await act(async () => tree.unmount()); await settle(); await settle();
  assert.equal(r.tags.size, 0); assert.equal(r.backListeners.size, 0); assert.equal(r.stateListeners.size, 0);
});
test('failed activation offers retry without exposing the photo', async () => {
  let attempts = 0; const r = runtime({ prevent: async () => { if (++attempts === 1) throw Error('Unavailable'); } }); let tree;
  await act(async () => { tree = create(React.createElement(r.PhotoViewerProvider, null, React.createElement(r.PhotoLightbox, { uri: 'secret.jpg', protectCapture: true, onClose() {} }))); await settle(); });
  assert.equal(tree.root.findAllByType('Image').length, 0); assert.match(content(tree), /Photo protection isn’t available/);
  const retry = tree.root.findAllByType('Button').find(b => b.props.accessibilityLabel === 'Retry photo protection');
  await act(async () => retry.props.onPress());
  await act(async () => { await settle(); await settle(); await settle(); });
  assert.equal(tree.root.findAllByType('Image').length, 1); await act(async () => tree.unmount()); await settle(); await settle();
});
test('identity switch disarms a still-mounted requester until a fresh selection', async () => {
  const r = runtime(); let tree, closed = 0;
  const app = (owner, uri) => React.createElement(r.PhotoViewerProvider, { identityKey: owner }, React.createElement(r.PhotoLightbox, { uri, protectCapture: true, onClose() { closed++; } }));
  await act(async () => { tree = create(app('a', 'secret.jpg')); await settle(); });
  assert.equal(tree.root.findAllByType('Image').length, 1);
  await act(async () => { tree.update(app('b', 'secret.jpg')); await settle(); });
  assert.equal(tree.root.findAllByType('Image').length, 0); assert.equal(closed, 1);
  await act(async () => { tree.update(app('b', null)); await settle(); });
  await act(async () => { tree.update(app('b', 'secret.jpg')); await settle(); });
  assert.equal(tree.root.findAllByType('Image').length, 1); await act(async () => tree.unmount()); await settle(); await settle();
});
test('backgrounding hides pixels, restores them on foreground, and Android back closes the photo', async () => {
  const r = runtime(); let tree, closed = 0;
  await act(async () => { tree = create(React.createElement(r.PhotoViewerProvider, null, React.createElement(r.PhotoLightbox, { uri: 'secret.jpg', protectCapture: true, onClose() { closed++; } }))); await settle(); });
  await act(async () => r.stateListeners.forEach(listener => listener('background'))); assert.equal(tree.root.findAllByType('Image').length, 0); assert.equal(r.tags.size, 1);
  await act(async () => r.stateListeners.forEach(listener => listener('active'))); assert.equal(tree.root.findAllByType('Image').length, 1);
  assert.equal([...r.backListeners][0](), true); assert.equal(closed, 1);
  await act(async () => tree.unmount()); await settle(); await settle();
});
test('missing root host and web protection never fall back to an unprotected photo', async () => {
  const r = runtime(); let tree;
  await act(async () => { tree = create(React.createElement(r.PhotoLightbox, { uri: 'secret.jpg', protectCapture: true, onClose() {} })); });
  assert.equal(tree.root.findAllByType('Image').length, 0); await act(async () => tree.unmount());
  const web = runtime({ platform: 'web' });
  await act(async () => { tree = create(React.createElement(web.PhotoViewerProvider, null, React.createElement(web.PhotoLightbox, { uri: 'secret.jpg', protectCapture: true, onClose() {} }))); await settle(); });
  assert.equal(tree.root.findAllByType('Image').length, 0); assert.match(content(tree), /Android or iPhone app/); assert.equal(web.calls.length, 0);
  await act(async () => tree.unmount()); await settle(); await settle();
});
test('unprotected message media retain their existing modal behavior', async () => {
  const r = runtime(); let tree;
  await act(async () => { tree = create(React.createElement(r.PhotoLightbox, { uri: 'message.jpg', onClose() {} })); });
  assert.equal(tree.root.findByType('Image').props.source.uri, 'message.jpg'); assert.equal(tree.root.findAllByType('Modal').length, 1); assert.equal(r.calls.length, 0);
  await act(async () => tree.unmount());
});
