// Repository checks complement the signed hardware checks in docs/PRIVATE-AI-FRIEND.md.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const mod = "modules/private-friend/";
const android = mod + "android/src/main/java/expo/modules/privatefriend/";
const kotlin = read(android + "PrivateFriendModule.kt");
const speech = read(android + "DeviceSpeech.kt");
const swift = read(mod + "ios/PrivateFriendModule.swift");
test("EAS and git include both native bridges, but exclude generated projects", () => {
  for (const name of [".gitignore", ".easignore"]) {
    const ignores = require("ignore")().add(read(name));
    for (const file of ["android/app/build.gradle", "ios/Snugglee/Info.plist"])
      assert.ok(ignores.ignores(file));
    for (const file of fs.readdirSync(path.join(root, mod), { recursive: true })) {
      assert.equal(
        ignores.ignores(mod + file.split(path.sep).join("/")),
        false,
        name + " excludes " + file,
      );
    }
  }
  const cfg = JSON.parse(read(mod + "expo-module.config.json"));
  assert.deepEqual(cfg.apple.modules, ["PrivateFriendModule"]);
  assert.deepEqual(cfg.android.modules, ["expo.modules.privatefriend.PrivateFriendModule"]);
  const info = JSON.parse(read("app.json")).expo.ios.infoPlist;
  for (const key of ["NSMicrophoneUsageDescription", "NSSpeechRecognitionUsageDescription"])
    assert.match(info[key], /AI friend/);
});
test("Both native targets provide the complete PrivateFriend interface", () => {
  for (const source of [kotlin, swift]) {
    assert.match(source, /Name\("PrivateFriend"\)/);
    for (const method of ["status", "prepare", "generate", "voices", "listen", "speak", "stop"])
      assert.ok(source.includes('("' + method + '")'), method);
  }
  assert.match(kotlin, /OnActivityEntersBackground/);
  assert.match(swift, /didEnterBackgroundNotification/);
  assert.match(kotlin, /Generation\.getClient/);
  assert.match(swift, /SystemLanguageModel\.default/);
});
test("Voice paths require device recognition and restrict voice output", () => {
  assert.match(swift, /supportsOnDeviceRecognition/);
  assert.match(swift, /requiresOnDeviceRecognition = true/);
  assert.match(swift, /voice\.identifier\.hasPrefix\("com\.apple\./);
  assert.match(swift, /tag\(voice\.language\) == tag\(locale\)/);
  assert.match(speech, /createOnDeviceSpeechRecognizer/);
  assert.doesNotMatch(speech, /\.createSpeechRecognizer\(/);
  assert.match(speech, /installedOnDeviceLanguages/);
  assert.match(speech, /!it\.isNetworkConnectionRequired/);
  assert.match(speech, /KEY_FEATURE_NOT_INSTALLED/);
  assert.match(speech, /systemEnginesOnly/);
});
test("No chat uploads, voice note files, persisted history, prompt caches or debug logs", () => {
  const files = fs.readdirSync(path.join(root, "src/friend")).map((file) => read("src/friend/" + file));
  for (const content of [...files, kotlin, swift, speech]) {
    assert.doesNotMatch(
      content,
      /AsyncStorage|supabase|expo-file-system|expo-sqlite|expo-audio|VoiceNoteRecorder|URLSession|OkHttp|UserDefaults|AVAudioFile|FileOutputStream|SharedPreferences|MediaRecorder|\.cachePrefix|\.sessionId\s*=|\bfetch\s*\(|console\.|\bprint(?:ln)?\s*\(|\bLog\.[a-z]+\(/,
    );
  }
});
test("ML Kit minimum can be omitted for the separate Android 7 build without reducing higher SDK floors", () => {
  const plugin = read("plugins/withPlayTargetSdk.js");
  for (const [legacy, before, after] of [
    [false, undefined, "26"],
    [false, "24", "26"],
    [false, "28", "28"],
    [true, undefined, undefined],
    [true, "24", "24"],
  ]) {
    const module = { exports: {} };
    const process = { env: { SNUGGLEE_LEGACY_ANDROID: legacy ? "1" : "0" } };
    const key = "android.minSdkVersion";
    new Function("module", "require", "process", plugin)(
      module,
      () => ({ withGradleProperties: (config, fn) => fn(config) }),
      process,
    );
    const { modResults } = module.exports({ modResults: before ? [{ key, value: before }] : [] });
    assert.equal(modResults.find((r) => r.key === key)?.value, after);
  }
  const gradle = read(mod + "android/build.gradle");
  assert.match(gradle, /if \(!enableNano\)[\s\S]*src\/legacy/);
  assert.match(
    gradle,
    /dependencies\s*\{\s*if \(enableNano\)\s*\{[^}]*implementation 'com\.google\.mlkit:genai-prompt:1\.0\.0'/,
  );
});
