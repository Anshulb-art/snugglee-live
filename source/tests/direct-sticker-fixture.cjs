const fs = require("node:fs");
const ts = require("typescript");
const source = file => ts.transpileModule(fs.readFileSync("src/components/"+file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
const pip = {
  PipSticker: "PipSticker",
  PIP_MOODS: ["hello", "laugh", "love", "clap", "wow", "shy", "cry", "mischief"]
    .map(id => ({ id, label: id[0].toUpperCase()+id.slice(1) })),
};
function direct(req, file = "DirectSticker.tsx") {
  const box = { exports: {} };
  new Function("module","exports","require",source(file))(box, box.exports, id => {
    if (id === "./PipSticker") return pip;
    return req(id === "./VoiceIcons" ? "../components/VoiceIcons" : id);
  });
  return box.exports;
}
module.exports = { pip, direct };
