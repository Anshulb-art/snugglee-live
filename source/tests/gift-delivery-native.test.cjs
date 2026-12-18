const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function load(file, inputs, timers = {}) {
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/', file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const result = {};
  new Function('exports', 'require', ...Object.keys(timers), outputText)(
    result, id => inputs[id] || require(id), ...Object.values(timers),
  );
  return result;
}

const rose = { id: 'a', giftName: 'Rose', artwork: 'rose', sender: 'Mia', recipient: 'Ali', quantity: 1 };
const receipt = { ...rose, senderId: 's1', recipientId: 'r1', giftId: 'g1', receivedAt: 10000 };

function room(rows = []) {
  let current, timer, lifecycle;
  const calls = [], reads = [];
  const supabase = {
    rpc: (_, args) => new Promise(resolve => calls.push({ args, resolve })),
    from: table => ({
      select() { return this; },
      eq(_, id) { this.room = id; return this; },
      in(_, ids) { reads.push([table, this.room, ids]); return this; },
      async abortSignal() { return { data: rows }; },
    }),
  };
  const app = {
    currentState: 'active',
    addEventListener(_, cb) { lifecycle = cb; return { remove() {} }; },
  };
  const mod = load('hooks/useRoomSocial.ts', {
    'react-native': { AppState: app },
    'expo-crypto': {},
    '../services/supabase': { supabase },
  }, { setInterval(fn) { timer = fn; }, clearInterval() {} });
  function Harness({ name = 'dance', visible = true }) {
    current = mod.useRoomSocial(name, 'user', true, visible);
    return null;
  }
  return {
    get value() { return current; },
    calls, reads, Harness,
    queue: mod.queueRoomGifts,
    tick: () => timer(),
    state(next) { app.currentState = next; lifecycle(next); },
    resolve(events) {
      calls.at(-1).resolve({ data: { serverTime: '2025-03-15T12:00:00Z', total: 1, events } });
    },
  };
}

test('rose combos keep distinct owners, currencies, senders and expiry windows separate', () => {
  const { queue } = room();
  const next = { ...receipt, id: 'b', quantity: 10, receivedAt: 12500 };
  const combined = queue([receipt], [next], 12500);
  assert.equal(combined[0].quantity, 11);
  assert.equal(combined[0].id, 'b');
  assert.equal(combined.length, 1);
  for (const change of [{ senderId: 's2' }, { giftId: 'g2' }, { recipientId: 'r2' }, { system: true },
    { artwork: 'crown' }, { receivedAt: 13900 }, { giftId: undefined }]) {
    assert.equal(queue([receipt], [{ ...next, ...change }], 13900).length, 2);
  }
  assert.deepEqual(queue([receipt], [], 18000), []);
  const overflow = Array.from({ length: 10 }, (_, n) => ({ ...next, id: String(n), senderId: String(n) }));
  assert.deepEqual(queue([receipt], overflow, 12500).map(event => event.id), ['a', '7', '8', '9']);
});

test('one scoped lookup confirms remote roses, stale and repeated receipts never replay', async () => {
  const r = room(['a', 'b'].map(id => ({ id, sender_id: 's1', recipient_id: 'r1', gift_id: 'g1' })));
  let tree;
  try {
    await act(async () => { tree = create(React.createElement(r.Harness)); });
    const first = { ...rose, created_at: '2025-03-15T11:59:59Z' };
    const second = { ...first, id: 'b' };
    await act(async () => r.resolve([first, second, { ...rose, id: 'old', created_at: '2025-03-15T11:59:43Z' }]));
    assert.ok(Math.abs((Date.now() + r.value.serverOffset.current) - Date.parse('2025-03-15T12:00:00Z')) < 5000);
    assert.deepEqual(r.reads, [['gift_receipts', 'dance', ['a', 'b']]]);
    assert.equal(r.value.giftEvents.length, 1);
    assert.equal(r.value.giftEvents[0].quantity, 2);
    const completeOld = r.value.finishGift;
    await act(async () => r.value.rememberGift({ ...receipt, id: 'c' }));
    await act(async () => completeOld());
    assert.equal(r.value.giftEvents[0].quantity, 3);
    await act(async () => r.value.finishGift());
    await act(async () => r.tick());
    await act(async () => r.resolve([first, second]));
    assert.deepEqual(r.value.giftEvents, []);
    assert.equal(r.reads.length, 1);
  } finally { if (tree) await act(async () => tree.unmount()); }
});

test('quiet mode, backgrounding and room changes invalidate local and remote deliveries', async () => {
  const r = room();
  let tree;
  try {
    await act(async () => { tree = create(React.createElement(r.Harness)); });
    const lateConfirmation = r.value.rememberGift;
    await act(async () => r.value.rememberGift(receipt));
    await act(async () => tree.update(React.createElement(r.Harness, { visible: false })));
    assert.equal(r.value.giftEvents.length, 0);
    await act(async () => r.resolve([rose]));
    await act(async () => r.value.rememberGift({ ...receipt, id: 'silent' }));
    assert.equal(r.value.giftEvents.length, 0);
    await act(async () => tree.update(React.createElement(r.Harness, { name: 'music' })));
    assert.equal(r.value.serverOffset.current, null);
    await act(async () => lateConfirmation({ ...receipt, id: 'late' }));
    assert.equal(r.value.giftEvents.length, 0);
    await act(async () => r.resolve([rose, { ...rose, id: 'unknown' }]));
    assert.equal(r.value.giftEvents.length, 2, 'identical names do not prove identity');
    await act(async () => r.state('background'));
    await act(async () => r.state('active'));
    assert.equal(r.value.giftEvents.length, 0);
    assert.deepEqual(r.calls.at(-1).args.p_payload, {});
  } finally { if (tree) await act(async () => tree.unmount()); }
});

test('gift art opens into a bouquet, handles reduced motion, and completes only once', async () => {
  let motionChanged, complete;
  let finishes = 0;
  const inputs = {
    'react-native': {
      Animated: {
        Value: class { setValue() {} interpolate() { return 1; } },
        View: 'AnimatedView',
        timing: () => ({ start(cb) { complete = cb; }, stop() {} }),
      },
      AccessibilityInfo: {
        isReduceMotionEnabled: async () => false,
        addEventListener(_, cb) { motionChanged = cb; return { remove() {} }; },
      },
      Easing: { linear: x => x },
      StyleSheet: { create: obj => obj, absoluteFill: {} },
      View: 'View', Text: 'Text',
      useWindowDimensions: () => ({ width: 320, fontScale: 1 }),
    },
    'react-native-svg': { __esModule: true, default: 'Svg', Ellipse: 'Ellipse', RadialGradient: 'RadialGradient',
      Defs: 'Defs', Path: 'Path', Stop: 'Stop', LinearGradient: 'LinearGradient' },
    'react-native-safe-area-context': {},
    'lucide-react-native': {},
    './SnuggleeCoin': {},
    './GiftArtwork': { GiftArtwork: 'GiftArtwork', GIFT_COLORS: { rose: '#FF5473', diamond: '#7DE6FF' }, resolveGiftArt: a => a },
  };
  inputs['./GiftBloom'] = load('components/GiftBloom.tsx', inputs);
  const { GiftAnimation } = load('components/GiftTray.tsx', inputs);
  const render = quantity => React.createElement(GiftAnimation, { compact: true, event: { ...rose, quantity }, onComplete: () => finishes++ });
  let tree;
  try {
    await act(async () => { tree = create(render(1)); });
    assert.equal(tree.root.findAllByType('GiftArtwork').length, 1);
    assert.equal(tree.root.findAllByProps({ testID: 'gift-opening-petal' }).length, 2);
    await act(async () => tree.update(render(10)));
    assert.equal(tree.root.findAllByType('GiftArtwork').length, 3);
    assert.equal(tree.root.findAllByProps({ testID: 'gift-bouquet-ribbon' }).length, 1);
    assert.ok(tree.root.findByProps({ accessibilityLabel: 'Mia sent 10 Rose to Ali' }));
    await act(async () => motionChanged(true));
    assert.equal(tree.root.findAllByProps({ testID: 'gift-opening-petal' }).length, 0);
    assert.equal(tree.root.findAllByType('GiftArtwork').length, 3);
    await act(async () => tree.update(React.createElement(GiftAnimation, {
      compact: true, event: { ...rose, artwork: 'diamond', giftName: 'Diamond' }, onComplete: () => finishes++,
    })));
    assert.equal(tree.root.findAllByProps({ testID: 'gift-prism' }).length, 2);
    complete({ finished: true }); complete({ finished: true });
    assert.equal(finishes, 1);
  } finally { if (tree) await act(async () => tree.unmount()); }
});
