const { readFileSync } = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { create, act } = require('react-test-renderer');

const sourceRoot = path.resolve(__dirname, '../../src/components');
const outputs = new Map();

function runtime({ reduced = false, width = 390, height = 844 } = {}) {
  let clock = 0, next = 0, tree;
  const listeners = new Map(), timers = new Map(), motions = [];
  const absoluteFill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 };
  class Value {
    constructor(value) { this.value = value; }
    setValue(value) { this.value = value; }
    interpolate(config) { return { animationTrack: config }; }
  }
  const listen = (event, fn) => {
    listeners.set(event, fn);
    return { remove() { listeners.delete(event); } };
  };
  const native = {
    View: 'View', Image: 'Image', Animated: {
      View: 'AnimatedView', Value,
      timing(value, config) {
        const motion = { value, config, start(callback) { this.callback = callback; }, stop() { this.stopped = true; } };
        motions.push(motion);
        return motion;
      },
      loop(motion) { motion.loop = true; return motion; },
    },
    Easing: { linear: value => value },
    AccessibilityInfo: { isReduceMotionEnabled: async () => reduced, addEventListener: listen },
    AppState: { currentState: 'active', addEventListener: listen },
    StyleSheet: { create: x => x, absoluteFill },
    useWindowDimensions: () => ({ width, height }),
  };
  const svg = Object.fromEntries(['Svg', 'Defs', 'Ellipse', 'LinearGradient', 'Path', 'RadialGradient', 'Stop']
    .map(tag => [tag, tag]));
  const compiled = new Map();
  const setTimer = (fn, ms) => { const id = ++next; timers.set(id, { fn, at: clock + ms }); return id; };
  const clearTimer = id => timers.delete(id);
  function load(filename) {
    if (compiled.has(filename)) return compiled.get(filename).exports;
    const module = { exports: {} };
    compiled.set(filename, module);
    if (!outputs.has(filename)) outputs.set(filename, ts.transpileModule(readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
    }).outputText);
    const customRequire = id => {
      if (id === 'react-native') return native;
      if (id === 'react-native-svg') return { __esModule: true, default: 'Svg', ...svg };
      if (id.endsWith('.png')) return path.resolve(path.dirname(filename), id);
      if (id.startsWith('.')) {
        const resolved = path.resolve(path.dirname(filename), id);
        if (['VehicleEntrance', 'VehicleEntranceScene', 'VehicleEntranceLighting', 'MotorcycleEntrance', 'EntranceAtmosphere'].includes(path.basename(resolved))) {
          return load(resolved + '.tsx');
        }
        if (id === './vehicleEntranceTextures') return load(resolved + '.ts');
        if (id === './SovereignEntrance') return { SovereignEntrance: 'SovereignEntrance' };
        return require(resolved);
      }
      return require(id);
    };
    new Function('require', 'module', 'exports', 'setTimeout', 'clearTimeout', 'Date',
      'requestAnimationFrame', outputs.get(filename))(customRequire, module, module.exports,
      setTimer, clearTimer, { now: () => clock }, () => { throw new Error('This entrance must not request JS frames'); });
    return module.exports;
  }
  const { AnimatedEntranceSequence } = load(path.join(sourceRoot, 'AnimatedEntranceSequence.tsx'));
  return {
    motions, timers, listeners,
    get tree() { return tree; },
    async mount(props, stageHeight = 194) {
      await act(async () => { tree = create(React.createElement(AnimatedEntranceSequence, props)); });
      await act(() => tree.root.findAllByType('View').find(v => v.props.onLayout).props.onLayout({
        nativeEvent: { layout: { width, height: props.compact ? 170 : stageHeight } },
      }));
    },
    images: () => tree.root.findAllByType('Image'),
    async load(images = tree.root.findAllByType('Image')) {
      await act(() => images.forEach(img => img.props.onLoad?.()));
    },
    async notify(event, value) { await act(() => listeners.get(event)?.(value)); },
    async time(at) {
      clock = at;
      for (const [id, entry] of timers) if (entry.at <= at) {
        timers.delete(id);
        await act(entry.fn);
      }
    },
    async finish(index = 0) { await act(() => motions[index].callback({ finished: true })); },
    async close() { if (tree) await act(() => tree.unmount()); },
  };
}

module.exports = { runtime };
