const fs = require("node:fs"),
  path = require("node:path"),
  Module = require("node:module"),
  ts = require("typescript");
const cache = new Map();
function load(name) {
  const file = path.resolve(
    __dirname,
    "../supabase/functions/_shared",
    name + ".ts",
  );
  if (cache.has(file)) return cache.get(file).exports;
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  cache.set(file, mod);
  const base = mod.require.bind(mod);
  mod.require = (id) =>
    id.startsWith("./game-")
      ? load(id.replace("./", "").replace(".ts", ""))
      : base(id);
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
  return mod.exports;
}
module.exports = { ...load("game-rules"), ...load("game-match"), ...load("game-pool") };
