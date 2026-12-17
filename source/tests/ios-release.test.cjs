const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawnSync } = require('node:child_process');
const plist = require('@expo/plist').default;
const { inspectIPA, inspectSimulator, verifyPrebuild } = require('../scripts/check-ios-build.cjs');
const { selectBuild } = require('../scripts/download-ios-build.cjs');
const root = path.resolve(__dirname, '..'), config = require('../app.json').expo;
function crc32(bytes) { let crc = 0xffffffff; for (const byte of bytes) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); } return (crc ^ 0xffffffff) >>> 0; }
function zip(entries) {
  const bodies = [], directory = []; let offset = 0;
  for (const [name, input] of entries) {
    const bytes = Buffer.from(input), filename = Buffer.from(name), local = Buffer.alloc(30), central = Buffer.alloc(46), crc = crc32(bytes);
    local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4); local.writeUInt32LE(crc, 14); local.writeUInt32LE(bytes.length, 18); local.writeUInt32LE(bytes.length, 22); local.writeUInt16LE(filename.length, 26);
    central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt32LE(crc, 16); central.writeUInt32LE(bytes.length, 20); central.writeUInt32LE(bytes.length, 24); central.writeUInt16LE(filename.length, 28); central.writeUInt32LE(offset, 42);
    bodies.push(local, filename, bytes); directory.push(central, filename); offset += local.length + filename.length + bytes.length;
  }
  const table = Buffer.concat(directory), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(table.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...bodies, table, end]);
}
function info(overrides = {}) { return { CFBundleIdentifier: config.ios.bundleIdentifier, CFBundleShortVersionString: config.version, CFBundleVersion: '12', CFBundleExecutable: 'Snugglee', NSMicrophoneUsageDescription: 'Join voice chat.', UIBackgroundModes: ['audio'], CFBundleURLTypes: [{ CFBundleURLSchemes: ['snugglee'] }], ...overrides }; }
function payload(overrides = {}) { return [['Info.plist', plist.build(info(overrides))], ['main.jsbundle', 'embedded release JavaScript'], ['Snugglee', 'native test fixture'], ['_CodeSignature/CodeResources', 'signature metadata fixture'], ['embedded.mobileprovision', 'provisioning fixture']].map(([name, bytes]) => ['Payload/Snugglee.app/' + name, bytes]); }
function temporary(t) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snugglee-ios-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; }

test('iOS artifact verification rejects wrong app, missing runtime and incomplete signing files', t => {
  const file = path.join(temporary(t), 'app.ipa');
  fs.writeFileSync(file, zip(payload())); const report = inspectIPA(file, config, '12'); assert.equal(report.bundleIdentifier, config.ios.bundleIdentifier); assert.ok(report.embeddedBundleBytes > 0);
  assert.throws(() => inspectIPA(file, config, '13'), /build number/);
  for (const name of ['main.jsbundle', 'Snugglee', '_CodeSignature/CodeResources', 'embedded.mobileprovision']) {
    fs.writeFileSync(file, zip(payload().filter(([entry]) => entry !== 'Payload/Snugglee.app/' + name))); assert.throws(() => inspectIPA(file, config), /missing/);
  }
  for (const changes of [{ CFBundleIdentifier: 'another.app' }, { CFBundleShortVersionString: '0.0.1' }, { UIBackgroundModes: [] }, { CFBundleURLTypes: [] }]) {
    fs.writeFileSync(file, zip(payload(changes))); assert.throws(() => inspectIPA(file, config));
  }
  fs.writeFileSync(file, zip(payload()).subarray(0, 45)); assert.throws(() => inspectIPA(file, config), /directory|complete/i);
});

test('simulator archive contains a runnable embedded app and cannot substitute for a device IPA', t => {
  const dir = temporary(t), app = path.join(dir, 'Snugglee.app'); fs.mkdirSync(app);
  for (const [name, value] of [['Info.plist', plist.build(info())], ['main.jsbundle', 'embedded simulator JavaScript'], ['Snugglee', 'simulator native fixture']]) fs.writeFileSync(path.join(app, name), value);
  const file = path.join(dir, 'app.tar.gz');
  const packed = spawnSync('tar', ['-czf', file, '-C', dir, 'Snugglee.app']); assert.equal(packed.status, 0);
  assert.equal(inspectSimulator(file, config, '12').artifactType, 'simulator-app');
  assert.throws(() => inspectIPA(file, config), /ZIP|directory/);
  fs.unlinkSync(path.join(app, 'main.jsbundle')); assert.equal(spawnSync('tar', ['-czf', file, '-C', dir, 'Snugglee.app']).status, 0);
  assert.throws(() => inspectSimulator(file, config), /main.jsbundle/);
});

test('completed iOS build selection is pinned to identity, version, profile and simulator status', () => {
  const base = { id: '12345678-1234-1234-1234-123456789012', status: 'FINISHED', platform: 'IOS', app: { id: config.extra.eas.projectId }, appIdentifier: config.ios.bundleIdentifier, appVersion: config.version, appBuildVersion: '12', artifacts: { applicationArchiveUrl: 'https://example.test/app.ipa' } };
  for (const [profile, simulator, distribution] of [['ios-simulator', true, 'INTERNAL'], ['ios-friends', false, 'INTERNAL'], ['ios-testflight', false, 'STORE']]) {
    const build = { ...base, buildProfile: profile, isForIosSimulator: simulator, distribution };
    assert.equal(selectBuild([build], config, profile).build, build);
    for (const changes of [{ status: 'ERRORED' }, { platform: 'ANDROID' }, { buildProfile: 'development' }, { isForIosSimulator: !simulator }, { distribution: 'WRONG' }, { appVersion: '0.1.0' }, { appIdentifier: 'wrong.app' }, { app: { id: 'other' } }, { artifacts: { applicationArchiveUrl: 'http://example.test/app' } }]) assert.throws(() => selectBuild([{ ...build, ...changes }], config, profile));
    assert.throws(() => selectBuild([build, build], config));
  }
});

test('iOS profiles preserve Android and configure standalone simulator, ad hoc and store builds', () => {
  const eas = require('../eas.json');
  for (const profile of ['ios-simulator', 'ios-friends']) { assert.equal(eas.build[profile].developmentClient, false); assert.equal(eas.build[profile].ios.buildConfiguration, 'Release'); assert.equal(eas.build[profile].environment, 'development'); }
  assert.equal(eas.build['ios-simulator'].ios.simulator, true); assert.equal(eas.build['ios-friends'].ios.simulator, false); assert.equal(eas.build['ios-friends'].distribution, 'internal');
  assert.equal(eas.build['ios-testflight'].extends, 'production'); assert.equal(eas.build['ios-testflight'].distribution, 'store'); assert.equal(eas.build['ios-testflight'].ios.simulator, false);
  assert.equal(eas.build.production.developmentClient, false); assert.equal(eas.build.production.environment, 'production'); assert.equal(eas.build.friends.android.buildType, 'apk'); assert.equal(eas.build.production.android.buildType, 'app-bundle');
  assert.equal(config.ios.bundleIdentifier, 'com.snugglee.app'); assert.equal(config.ios.usesAppleSignIn, true); assert.ok(config.plugins.includes('expo-apple-authentication'));
  const hooks = require('../package.json').scripts; assert.match(hooks['eas-build-post-install'], /check-native-build.cjs prebuild/); assert.match(hooks['eas-build-on-success'], /check-native-build.cjs artifact/);
  const ignore = require('ignore')().add(fs.readFileSync(path.join(root, '.easignore'), 'utf8'));
  for (const file of ['IOS-BUILDS/app.ipa', 'ios-testflight-build.json', 'ios-friends-build.json', 'sample.mobileprovision']) assert.equal(ignore.ignores(file), true, file);
  for (const file of ['scripts/check-native-build.cjs', 'scripts/check-ios-build.cjs', 'plugins/withIOSRelease.js', 'node_modules/../app.json']) if (!file.includes('..')) assert.equal(ignore.ignores(file), false, file);
});

test('native iOS prebuild contains actual voice, sign-in, push and room link entitlements', t => {
  if (!fs.existsSync(path.join(root, 'ios'))) return t.skip('Run npx expo prebuild --platform ios --no-install to verify generated native configuration.');
  const report = verifyPrebuild(root); assert.equal(report.appleSignIn, true); assert.equal(report.backgroundAudio, true);
  const generated = plist.parse(fs.readFileSync(path.join(root, 'ios/Snugglee/Info.plist'), 'utf8'));
  assert.equal(generated.UIUserInterfaceStyle, 'Automatic', 'Follow phone requires the iOS appearance override to be automatic'); assert.equal(generated.NSLocalNetworkUsageDescription, undefined); assert.equal(generated.NSBonjourServices, undefined);
});
