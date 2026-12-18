const fs = require("node:fs");
const ts = require("typescript");
const path = require("node:path");

function compile(filename) {
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, "../src", filename), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  return new Function("exports", "require", code);
}
const service = compile("services/aiContacts.ts");
const components = compile("friend/FriendContacts.tsx");

module.exports = function contacts(options = {}) {
  const disk = new Map(
    Object.entries(options.initial || {}).map(([user, names]) => [
      "snugglee.ai-friends.v1." + user,
      JSON.stringify(names),
    ]),
  );
  const storage = {
    getItem: async (key) => disk.get(key) ?? null,
    setItem: async (key, value) => {
      disk.set(key, value);
    },
    removeItem: async (key) => {
      disk.delete(key);
    },
    ...options.storage,
  };
  const names = { get: (obj, key) => obj[key] ?? key };
  const mocks = {
    react: require("react"),
    "react/jsx-runtime": require("react/jsx-runtime"),
    "react-native": new Proxy({ StyleSheet: { create: (x) => x, hairlineWidth: 1 } }, names),
    "@react-native-async-storage/async-storage": storage,
    "../services/aiContacts": {},
    "../components/VoiceIcons": new Proxy({}, names),
    "../theme/appearance": require("./appearance-fixture.cjs"),
    "./FriendPortrait": { FriendPortrait: "FriendPortrait" },
    "./FriendSession": { friends: { Mira: { accent: "#FFAA91" }, Arin: { accent: "#C3B3FF" } } },
  };
  const resolve = (id) => {
    if (!mocks[id]) throw new Error("Unexpected contact dependency " + id);
    return mocks[id];
  };
  service(mocks["../services/aiContacts"], resolve);
  const api = {};
  components(api, resolve);
  return { api, disk, storage };
};
