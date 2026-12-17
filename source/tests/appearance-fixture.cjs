// Load the actual palettes and hooks in isolated component tests without
// loading native RN code or touching the developer's device storage.
const ts = require("typescript");
const fs = require("node:fs");
const path = require("node:path");
function load(file, resolve) {
  const script = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, "../src/theme", file), "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
  }).outputText;
  const exports = {};
  new Function("exports", "require", script)(exports, resolve);
  return exports;
}
function appearance({ phone = () => "light", getItem = async () => null, setItem = async () => {} } = {}) {
  const modules = {
    "react-native": { useColorScheme: phone },
    "@react-native-async-storage/async-storage": { getItem, setItem },
    "./clean": load("clean.ts", require),
    "./tokens": load("tokens.ts", require),
  };
  return load("appearance.tsx", (id) => modules[id] ?? require(id));
}
module.exports = { ...appearance(), appearance };
