// Load the real room context for isolated native renders. Images only need a resource ID.
const fs = require("node:fs");
const ts = require("typescript");
function load(file, resolve) {
  const mod = { exports: {} };
  const source = fs.readFileSync(__dirname + "/../src/room/" + file, "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  new Function("module", "exports", "require", code)(mod, mod.exports, resolve);
  return mod.exports;
}
const themes = load("roomThemes.ts", (id) => (/\.(png|jpe?g)$/.test(id) ? 1 : require(id)));
const context = load("RoomTone.tsx", (id) => (id === "./roomThemes" ? themes : require(id)));
module.exports = { ...context, themes };
