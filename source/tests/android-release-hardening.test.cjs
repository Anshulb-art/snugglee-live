const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const withReleaseHardening = require('../plugins/withReleaseHardening');

const bridgeRule = '-dontwarn livekit.org.jni_zero.JniZeroJni';

function temporaryAndroid(t, existing) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'snugglee-r8-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'app'));
  const file = path.join(root, 'app/proguard-rules.pro');
  if (existing !== undefined) fs.writeFileSync(file, existing);
  return { root, file };
}

async function applyRules(root) {
  const config = withReleaseHardening({});
  await config.mods.android.dangerous({
    ...config,
    modRequest: { platformProjectRoot: root },
  });
}

test('release rules cover only the omitted M150 bridge and preserve native reflection rules', async t => {
  for (const existing of [undefined, '# Existing custom rule\n-keep class example.Native { *; }\n\n# Snugglee native voice reflection\n-keep class io.agora.** { *; }\n']) {
    const fixture = temporaryAndroid(t, existing);
    await applyRules(fixture.root);
    const generated = fs.readFileSync(fixture.file, 'utf8');
    if (existing) assert.ok(generated.startsWith(existing), 'existing app/native rules must survive');
    assert.deepEqual(generated.split(/\r?\n/).filter(line => /^-dontwarn\b/.test(line)), [bridgeRule]);
    assert.equal(generated.split('-keep class io.agora.** { *; }').length - 1, 1);
    assert.doesNotMatch(generated, /^-(ignorewarnings|dontshrink|dontoptimize|dontobfuscate)\b/m);
    await applyRules(fixture.root);
    assert.equal(fs.readFileSync(fixture.file, 'utf8'), generated, 'regeneration must not duplicate rules');
  }
});

test('release hardening replaces disabled properties without altering unrelated configuration', async () => {
  const config = withReleaseHardening({});
  const result = await config.mods.android.gradleProperties({
    ...config,
    modResults: [
      { type: 'property', key: 'android.enableMinifyInReleaseBuilds', value: 'false' },
      { type: 'property', key: 'android.enableShrinkResourcesInReleaseBuilds', value: 'false' },
      { type: 'property', key: 'reactNativeArchitectures', value: 'armeabi-v7a,arm64-v8a' },
    ],
    modRequest: {},
  });
  for (const key of ['android.enableMinifyInReleaseBuilds', 'android.enableShrinkResourcesInReleaseBuilds']) {
    assert.deepEqual(result.modResults.filter(item => item.key === key).map(item => item.value), ['true']);
  }
  assert.equal(result.modResults.find(item => item.key === 'reactNativeArchitectures').value, 'armeabi-v7a,arm64-v8a');
});

function gradleBlock(text, name) {
  const match = new RegExp('\\b' + name + '\\s*\\{').exec(text);
  assert.ok(match, name + ' Gradle block must exist');
  const start = match.index + match[0].length;
  let depth = 1;
  for (let index = start; index < text.length; index++) {
    if (text[index] === '{') depth++;
    if (text[index] === '}' && --depth === 0) return text.slice(start, index);
  }
  assert.fail(name + ' Gradle block must close');
}

test('installed Expo Android template merges the generated rule file only into release R8', () => {
  const archive = path.join(path.dirname(require.resolve('expo/package.json')), 'template.tgz');
  const result = spawnSync('tar', ['-xOzf', archive, 'package/android/app/build.gradle'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const gradle = result.stdout;
  const types = gradleBlock(gradle, 'buildTypes');
  const release = gradleBlock(types, 'release');
  const debug = gradleBlock(types, 'debug');
  assert.match(release, /proguardFiles\s+getDefaultProguardFile\(["']proguard-android\.txt["']\),\s*["']proguard-rules\.pro["']/);
  assert.doesNotMatch(debug, /proguardFiles|minifyEnabled\s+true/);
  assert.match(gradle, /def enableMinifyInReleaseBuilds\s*=\s*\(findProperty\('android\.enableMinifyInReleaseBuilds'\)\s*\?:\s*false\)\.toBoolean\(\)/);
  assert.match(release, /minifyEnabled\s+enableMinifyInReleaseBuilds/);
  assert.match(release, /findProperty\('android\.enableShrinkResourcesInReleaseBuilds'\)/);
  assert.match(release, /shrinkResources\s+enableShrinkResources\.toBoolean\(\)/);
});
