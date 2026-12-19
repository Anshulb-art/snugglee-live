// Exercise the production React tree while observing native animation requests.
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function component(name) {
  const file = path.join(__dirname, "../../src/components", name + ".tsx");
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS, esModuleInterop: true,
    },
  }).outputText;
  return new Function("exports", "require", code);
}
const art = component("GifterArt"), medal = component("GifterMedal");

module.exports = function runtime({ reduced = false, state = "active" } = {}) {
  const listeners = new Map(), started = [];
  function addEventListener(name, fn) {
    listeners.set(fn, name);
    return { remove: () => listeners.delete(fn) };
  }
  function emit(name, value) {
    if (name === "change") native.AppState.currentState = value;
    for (const [fn, type] of [...listeners]) if (type === name) fn(value);
  }
  class Value {
    setValue() {}
    stopAnimation() { this.running?.stop(); }
    interpolate(config) { return config; }
  }
  const native = {
    View: "View", Text: "Text", StyleSheet: { create: obj => obj, absoluteFill: { position: "absolute" } },
    AccessibilityInfo: { addEventListener, isReduceMotionEnabled: async () => reduced },
    AppState: { addEventListener, currentState: state },
    Easing: { linear: x => x },
    Animated: {
      View: "AnimatedView", Value,
      timing(value, config) {
        return {
          config,
          start() { started.push(this); value.running = this; },
          stop() { this.stopped = true; },
        };
      },
      loop(animation) { animation.looped = true; return animation; },
    },
  };
  const imports = {
    "react-native": native,
    "react-native-svg": new Proxy({ __esModule: true, default: "Svg" }, { get: (obj, key) => obj[key] ?? String(key) }),
    "./GifterArt": {},
  };
  const resolve = id => imports[id] ?? require(id);
  const api = {};
  art(imports["./GifterArt"], resolve);
  medal(api, resolve);
  return { ...api, started, listeners, emit };
};
