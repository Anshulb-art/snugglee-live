const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
function load(file, mocks, timers = {}) {
  mocks['./RoomTone'] = require('./room-tone-harness.cjs');
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function('module', 'exports', 'require', 'setTimeout', 'clearTimeout', code)(
    module, module.exports, id => mocks[id] ?? require(id), timers.setTimeout ?? setTimeout, timers.clearTimeout ?? clearTimeout,
  );
  return module.exports;
}
const jewel = load('src/room/RoomHeartJewel.tsx', {
  'react-native-svg': {
    __esModule: true, default: 'Svg', Circle: 'Circle', Defs: 'Defs',
    Path: 'Path', RadialGradient: 'RadialGradient', Stop: 'Stop',
  },
});
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function overlayRuntime(query = Promise.resolve(false)) {
  const animations = [], listeners = {}, measurements = [];
  class Value { interpolate(config) { return config; } }
  const mocks = {
    'react-native': {
      View: 'View',
      StyleSheet: { absoluteFill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } },
      useWindowDimensions: () => ({ width: 390, height: 844 }),
      AccessibilityInfo: { isReduceMotionEnabled: () => query, addEventListener: (name, fn) => { listeners[name] = fn; return { remove: () => delete listeners[name] }; } },
      AppState: { currentState: 'active', addEventListener: (name, fn) => { listeners[name] = fn; return { remove: () => delete listeners[name] }; } },
      Easing: { linear: 'linear' },
      Animated: { View: 'AnimatedView', Value, timing: (value, config) => {
        const animation = { config, stopped: false, start: done => { animation.done = done; }, stop: () => { animation.stopped = true; } };
        animations.push(animation); return animation;
      } },
    },
    './RoomHeartJewel': jewel,
  };
  const exports = load('src/room/RoomHeartOverlay.tsx', mocks), ref = React.createRef();
  let tree;
  return {
    ...exports, ref, listeners, measurements, animations,
    get tree() { return tree; },
    get overlay() { return tree.root.findByProps({ testID: 'room-heart-overlay' }); },
    get particles() { return tree.root.findAllByType('AnimatedView'); },
    async mount(roomId = 'room') {
      await act(async () => { tree = create(React.createElement(exports.RoomHeartOverlay, { ref, roomId }), {
        createNodeMock: element => element.props.testID === 'room-heart-overlay' ? { measureInWindow: callback => measurements.push(callback) } : null,
      }); });
    },
    async update(roomId, quality) { await act(async () => tree.update(React.createElement(exports.RoomHeartOverlay, { ref, roomId, quality }))); },
    async burst(amount = 1, origin) { await act(async () => ref.current.burst(amount, origin)); },
    async unmount() { await act(async () => tree.unmount()); },
  };
}
function reactionRuntime() {
  const calls = [], bursts = [], subscriptions = [], removed = [], timers = new Map();
  let timerId = 0, nonce = 0, rpc = async () => ({ total: 10 });
  const mocks = {
    'react-native': { View: 'View', Pressable: 'Pressable', Text: 'Text' },
    './RoomHeartJewel': jewel,
    'expo-crypto': { randomUUID: () => `nonce-${++nonce}` },
    '../services/supabase': { supabase: {
      channel: name => {
        const item = { name, on(type, filter, callback) { item.callback = callback; item.filter = filter; return item; }, subscribe() { subscriptions.push(item); return item; } };
        return item;
      }, removeChannel: channel => { removed.push(channel); },
    } },
    './api': { checkedRpc: (name, args) => { calls.push({ name, args }); return rpc(args); } },
    './RoomSurface': { ink: { surface: '#111', danger: '#f99' } },
  };
  const { RoomReactionLayer } = load('src/room/RoomReactionLayer.tsx', mocks, {
    setTimeout: (fn, delay) => { const id = ++timerId; timers.set(id, { fn, delay }); return id; },
    clearTimeout: id => timers.delete(id),
  });
  const props = { roomId: 'room', userId: 'self', total: 4, enabled: true, onBurst: (...args) => bursts.push(args) };
  let tree;
  return {
    props, calls, bursts, subscriptions, removed, timers,
    get tree() { return tree; },
    get button() { return tree.root.findAllByType('Pressable')[0]; },
    setRpc(fn) { rpc = fn; },
    async render(next = {}) { Object.assign(props, next); await act(async () => {
      const element = React.createElement(RoomReactionLayer, props); if (tree) tree.update(element); else tree = create(element);
    }); },
    async tap(times = 1) { await act(async () => { for (let i = 0; i < times; i++) this.button.props.onPress({ nativeEvent: { pageX: 350, pageY: 710 } }); }); },
    async tick() { const timer = timers.entries().next().value; assert.ok(timer, 'a batch timer exists'); timers.delete(timer[0]); await act(async () => timer[1].fn()); },
    async unmount() { await act(async () => tree.unmount()); },
  };
}

test('one tap launches a staggered stream of seven native-driven hearts from the actual touch point', async () => {
  const r = overlayRuntime(); await r.mount();
  await act(async () => r.overlay.props.onLayout({ nativeEvent: { layout: { width: 320, height: 690 } } }));
  r.measurements.at(-1)(12, 24, 320, 690);
  await r.burst(1, { pageX: 300, pageY: 610 });
  assert.equal(r.particles.length, 7);
  assert.equal(r.overlay.props.pointerEvents, 'none');
  assert.equal(r.overlay.props.accessibilityElementsHidden, true);
  const paths = [], gradients = new Set();
  assert.equal(r.particles[0].props.style.opacity.outputRange[0], .75, 'first heart is visible immediately');
  assert.deepEqual(r.animations.map(({config}) => config.delay), [0,115,230,345,460,575,690]);
  for (const particle of r.particles) {
    const transforms = particle.props.style.transform;
    const x = transforms.find(value => value.translateX).translateX.outputRange;
    const y = transforms.find(value => value.translateY).translateY.outputRange;
    assert.equal(x[0], 288); assert.equal(y[0], 586); assert.ok(y.at(-1) < 690 * .37);
    assert.ok(x.every(value => value > 320 * .68), 'hearts stay to the right of most room content');
    assert.ok(x.some((value, i) => value > x[i - 1]) && x.some((value, i) => value < x[i - 1]), 'a floating heart curls both ways');
    const gradient = particle.findByType('RadialGradient').props.id;
    assert.ok(particle.findAllByType('Path').some(node => node.props.fill === 'url(#' + gradient + ')'));
    gradients.add(gradient);
    paths.push(x.join(','));
    assert.equal(particle.props.style.opacity.outputRange.at(-1), 0);
  }
  assert.equal(gradients.size, 7, 'SVG paint references are unique across overlapping hearts');
  assert.equal(new Set(paths).size, 7);
  assert.ok(r.animations.every(({config}) => config.useNativeDriver && !config.isInteraction && config.duration < 2500));
  await r.unmount(); assert.ok(r.animations.every(animation => animation.stopped));
});

test('curved heart paths remain inside narrow and wide room bounds, with varied size and colour', () => {
  const { makeRoomHeartParticle } = overlayRuntime();
  const sizes = new Set(), colours = new Set();
  for (const [width, height] of [[240, 400], [320, 690], [390, 844], [820, 460]]) {
    for (let lane = 0; lane < 7; lane++) {
      const heart = makeRoomHeartParticle(lane + 1, lane, width, height);
      sizes.add(heart.size); colours.add(heart.colour);
      assert.ok(heart.x.every(x => x - heart.size / 2 >= 0 && x + heart.size / 2 <= width));
      assert.ok(heart.y.every(y => y - heart.size / 2 >= 0 && y + heart.size / 2 <= height));
      assert.ok(heart.y.every((y, i) => i === 0 || y <= heart.y[i - 1]));
    }
  }
  assert.ok(sizes.size > 2); assert.ok(colours.size >= 3);
});

test('rapid bursts preserve travelling hearts at the 24 cap and refill only freed capacity', async () => {
  const r = overlayRuntime(); await r.mount();
  await r.burst();
  const firstWave = [...r.animations];
  const particleIds = () => r.tree.root.findAll(node => node.props.particle && typeof node.props.particle.id === 'number').map(node => node.props.particle.id);
  const firstIds = particleIds();
  for (let i = 0; i < 10; i++) await r.burst();
  assert.equal(r.particles.length, 24); assert.equal(r.MAX_ROOM_HEART_PARTICLES, 24);
  assert.equal(r.animations.length, 24, 'saturated taps do not restart or replace travelling hearts');
  assert.ok(firstWave.every(animation => !animation.stopped));
  assert.ok(firstIds.every(id => particleIds().includes(id)), 'the first tap still completes its path');
  await act(async () => { for (const animation of firstWave.slice(0, 3)) animation.done({ finished: true }); });
  assert.equal(r.particles.length, 21);
  const stillTravelling = particleIds();
  await r.burst();
  assert.equal(r.particles.length, 24); assert.equal(r.animations.length, 27, 'only the three freed slots are filled');
  assert.ok(stillTravelling.every(id => particleIds().includes(id)));
  await act(async () => { for (const animation of r.animations) animation.done({ finished: true }); });
  assert.equal(r.particles.length, 0);
  await r.burst(Number.MAX_SAFE_INTEGER); assert.equal(r.particles.length, 11);
  await r.burst(NaN); await r.burst(-1); assert.equal(r.particles.length, 11);
  await r.unmount();
});

test('reduced-motion changes, backgrounding and stale query results never revive a cleared burst', async () => {
  const query = deferred(), r = overlayRuntime(query.promise); await r.mount();
  await r.burst(); assert.equal(r.particles.length, 0, 'the initial accessibility preference is respected before it resolves');
  await act(async () => r.listeners.reduceMotionChanged(true));
  await act(async () => query.resolve(false));
  await r.burst(); assert.equal(r.particles.length, 0, 'a stale initial query cannot override a newer preference');
  await act(async () => r.listeners.reduceMotionChanged(false));
  await r.burst(); assert.equal(r.particles.length, 7);
  await act(async () => r.listeners.change('background'));
  assert.equal(r.particles.length, 0); assert.ok(r.animations.every(animation => animation.stopped));
  await r.burst(); assert.equal(r.particles.length, 0);
  await act(async () => r.listeners.change('active'));
  await r.burst(); assert.equal(r.particles.length, 7);
  await act(async () => r.listeners.reduceMotionChanged(true)); assert.equal(r.particles.length, 0);
  const handle = r.ref.current; await r.unmount();
  handle.burst(); assert.deepEqual(Object.keys(r.listeners), []);
});

test('room changes clear effects and ignore old native measurement and animation callbacks', async () => {
  const r = overlayRuntime(); await r.mount(); const stale = r.measurements[0];
  await r.burst(); const oldAnimation = r.animations[0];
  await r.update('new-room'); assert.equal(r.particles.length, 0);
  stale(999, 999, 80, 80);
  r.measurements.at(-1)(20, 50, 320, 650);
  await r.burst(1, { pageX: 280, pageY: 610 });
  const x = r.particles[0].props.style.transform[0].translateX.outputRange;
  assert.equal(x[0], 260);
  await act(async () => oldAnimation.done({ finished: true })); assert.equal(r.particles.length, 7);
  await r.unmount(); stale(0, 0, 99, 99);
});

test('heart taps respond immediately but confirmed counts wait for the original batched RPC', async () => {
  const r = reactionRuntime(); await r.render(); await r.tap(31);
  assert.equal(r.bursts.length, 31); assert.deepEqual(r.bursts[0], [1, { pageX: 350, pageY: 710 }]);
  assert.match(r.button.props.accessibilityLabel, /4 room hearts/); assert.equal(r.calls.length, 0);
  assert.equal(r.timers.size, 1); assert.equal([...r.timers.values()][0].delay, 180);
  await r.tick(); assert.deepEqual(r.calls[0], { name: 'room_reaction_burst', args: { p_room: 'room', p_count: 20, p_key: 'nonce-1' } });
  assert.match(r.button.props.accessibilityLabel, /10 room hearts/);
  assert.equal([...r.timers.values()][0].delay, 350); await r.tick();
  assert.equal(r.calls[1].args.p_count, 11); assert.equal(r.calls[1].args.p_key, 'nonce-2');
  await r.unmount(); assert.equal(r.removed.length, 1); assert.equal(r.timers.size, 0);
});

test('failed heart batches retry with the same nonce while disabled taps and retry controls are guarded', async () => {
  const r = reactionRuntime(); r.setRpc(async () => { throw new Error('Try again'); });
  await r.render(); await r.tap(5); await r.tick();
  assert.match(r.button.props.accessibilityLabel, /4 room hearts/);
  const failedKey = r.calls[0].args.p_key;
  await r.render({ enabled: false }); const oldBursts = r.bursts.length;
  await r.tap();
  const retry = r.tree.root.findAllByType('Pressable')[1]; assert.equal(retry.props.disabled, true);
  await act(async () => retry.props.onPress()); assert.equal(r.calls.length, 1); assert.equal(r.bursts.length, oldBursts);
  await r.render({ enabled: true }); r.setRpc(async () => ({ total: 9 }));
  await act(async () => r.tree.root.findAllByType('Pressable')[1].props.onPress());
  assert.equal(r.calls[1].args.p_key, failedKey); assert.equal(r.calls[1].args.p_count, 5);
  assert.match(r.button.props.accessibilityLabel, /9 room hearts/); await r.unmount();
});

test('remote pulses use the newest callback, ignore self echoes and cannot leak across room visits', async () => {
  const r = reactionRuntime(); await r.render(); const old = r.subscriptions[0];
  assert.equal(old.filter.filter, 'room_id=eq.room');
  await act(async () => { old.callback({ new: { actor_id: 'self', amount: 3 } }); old.callback({}); old.callback({ new: { actor_id: 'other', amount: -1 } }); });
  assert.equal(r.bursts.length, 0);
  const latest = []; await r.render({ onBurst: amount => latest.push(amount) }); assert.equal(r.subscriptions.length, 1);
  await act(async () => old.callback({ new: { actor_id: 'other', amount: 100 } })); assert.deepEqual(latest, [20]);
  await r.render({ roomId: 'next', total: 2 });
  await act(async () => old.callback({ new: { actor_id: 'other', amount: 3 } })); assert.deepEqual(latest, [20]);
  assert.match(r.button.props.accessibilityLabel, /2 room hearts/); assert.equal(r.removed[0], old);
  await r.unmount();
});

test('an old pending RPC cannot overwrite the next room count or reset its in-flight nonce', async () => {
  const first = deferred(), second = deferred(), r = reactionRuntime();
  r.setRpc(() => first.promise); await r.render(); await r.tap(); await r.tick();
  await r.render({ roomId: 'next', total: 2 }); r.setRpc(() => second.promise);
  await r.tap(); await r.tick();
  await act(async () => first.resolve({ total: 999 }));
  assert.match(r.button.props.accessibilityLabel, /2 room hearts/);
  await r.tap(); assert.equal(r.timers.size, 0, 'the new room remains pending after an old completion');
  await act(async () => second.resolve({ total: 3 }));
  assert.match(r.button.props.accessibilityLabel, /3 room hearts/);
  assert.equal(r.timers.size, 1); await r.unmount(); assert.equal(r.timers.size, 0);
});

test('keyboard presses use a safe toolbar origin and rapid taps do not push back the first send', async () => {
  const r = reactionRuntime(); await r.render();
  assert.equal(r.button.findAllByType('RadialGradient').length, 1);
  const style = r.button.props.style;
  assert.notEqual(style({ pressed: true }).backgroundColor, style({ pressed: false }).backgroundColor);
  await act(async () => r.button.props.onPress({ nativeEvent: { pageX: 0, pageY: 0 } }));
  assert.deepEqual(r.bursts[0], [1, undefined]);
  const firstTimer = r.timers.keys().next().value;
  await r.tap(12);
  assert.equal(r.timers.size, 1);
  assert.equal(r.timers.keys().next().value, firstTimer);
  await r.tick();
  assert.equal(r.calls[0].args.p_count, 13);
  await r.unmount();
});

test('server heart limits leave the count confirmed, clear the queue and can be dismissed without retry', async () => {
  const r = reactionRuntime();
  r.setRpc(async () => ({ code: 'daily_limit', total: 4 }));
  await r.render(); await r.tap(28); await r.tick();
  assert.match(r.button.props.accessibilityLabel, /4 room hearts/);
  assert.equal(r.timers.size, 0);
  const notice = r.tree.root.findAllByType('Pressable')[1];
  assert.match(notice.props.accessibilityLabel, /dismiss/);
  await act(async () => notice.props.onPress());
  assert.equal(r.calls.length, 1);
  assert.equal(r.tree.root.findAllByType('Pressable').length, 1);
  await r.unmount();
});

test('quality bounds particle count and clears in-flight motion on a tier change', async () => {
  const r = overlayRuntime();
  await r.mount();
  try {
    await r.update("room", "standard");
    await r.burst();
    assert.equal(r.particles.length, 3);
    await r.burst(50);
    await r.burst(50);
    assert.equal(r.particles.length, 8);
    await r.update("room", "ultra");
    assert.equal(r.particles.length, 0);
    assert.ok(r.animations.every(a => a.stopped));
    await r.burst();
    assert.equal(r.particles.length, 10);
    await r.burst(50);
    await r.burst(50);
    assert.equal(r.particles.length, r.MAX_ROOM_HEART_PARTICLES);
  } finally { await r.unmount(); }
});
