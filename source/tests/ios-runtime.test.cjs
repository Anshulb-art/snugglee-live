const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), ts = require("typescript");
const React = require("react"), { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
const code = (file) => ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

function microphone({ granted = false, canAskAgain = true, accepted = false, hold } = {}) {
  const calls = []; const module = { exports: {} };
  new Function("require", "exports", code("src/services/microphonePermission.ts"))((id) => {
    if (id === "react-native") return { Platform: { OS: "ios" } };
    if (id === "expo-audio") return {
      getRecordingPermissionsAsync: async () => { calls.push("check"); if (hold) await hold; return { granted, canAskAgain }; },
      requestRecordingPermissionsAsync: async () => { calls.push("request"); return { granted: accepted }; },
    };
    throw new Error(id);
  }, module.exports);
  return { calls, request: module.exports.ensureMicrophonePermission };
}
test("iOS denied microphone never reports granted or opens capture, and permanent denial does not re-prompt", async () => {
  const denied = microphone(); assert.equal(await denied.request("room"), false); assert.deepEqual(denied.calls, ["check", "request"]);
  const permanent = microphone({ canAskAgain: false }); assert.equal(await permanent.request("game"), false); assert.deepEqual(permanent.calls, ["check"]);
  const allowed = microphone({ granted: true }); assert.equal(await allowed.request(), true); assert.deepEqual(allowed.calls, ["check"]);
});
test("simultaneous iOS mic requests share one system prompt and recheck later Settings changes", async () => {
  let finish; const hold = new Promise((resolve) => { finish = resolve; });
  const mic = microphone({ hold, accepted: true });
  const room = mic.request("room"), game = mic.request("game"); finish();
  assert.deepEqual(await Promise.all([room, game]), [true, true]); assert.deepEqual(mic.calls, ["check", "request"]);
  await mic.request(); assert.equal(mic.calls.filter((x) => x === "check").length, 2);
});
test("iOS keyboard state moves before the keyboard animation and unregisters listeners", async () => {
  const listeners = new Map(); const module = { exports: {} }; let visible, tree;
  new Function("require", "exports", code("src/hooks/useKeyboardVisible.ts"))((id) => id === "react" ? React : {
    Platform: { OS: "ios" }, Keyboard: { isVisible: () => false, addListener: (name, callback) => { listeners.set(name, callback); return { remove: () => listeners.delete(name) }; } },
  }, module.exports);
  function Component() { visible = module.exports.useKeyboardVisible(); return null; }
  await act(() => { tree = create(React.createElement(Component)); });
  assert.equal(visible, false); assert.equal(listeners.has("keyboardDidShow"), false);
  await act(() => listeners.get("keyboardWillShow")()); assert.equal(visible, true);
  await act(() => listeners.get("keyboardWillHide")()); assert.equal(visible, false);
  await act(() => tree.unmount()); assert.equal(listeners.size, 0);
});
