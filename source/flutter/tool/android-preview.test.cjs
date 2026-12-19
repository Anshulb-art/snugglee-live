'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { test } = require('node:test');
const { preview } = require('./android-preview.cjs');

const config = {
  SUPABASE_URL: 'https://project.invalid',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fake',
  GOOGLE_WEB_CLIENT_ID: '123-example.apps.googleusercontent.com',
};

function write(root, file, text) {
  const dst = path.join(root, file);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, text);
}

// Stub the Flutter CLI only. Run the existing native configuration helper on
// a fixture to verify host isolation, while leaving the real project intact.
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'snugglee fixture '));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  write(root, 'assets/brand/app-icon.png', 'icon');
  for (const file of ['lib/core/models.dart', 'lib/ui/design.dart', 'lib/ui/room_visuals.dart',
    'lib/ui/room_rank.dart', 'lib/core/api.dart', 'assets/brand/logo.png', 'assets/room/lotus.png']) {
    write(root, file, file);
  }
  write(root, 'lib/main.dart', 'keep app');
  write(root, 'lib/room_preview.dart', 'keep preview');
  write(root, 'test/widget_test.dart', 'keep test');
  write(root, 'tool/configure-android.cjs', fs.readFileSync(path.join(__dirname, 'configure-android.cjs')));
  const calls = [];
  function run(args, cwd) {
    calls.push(args.join(' '));
    if (args[0] === 'create') {
      assert.notEqual(cwd, root);
      write(cwd, 'lib/main.dart', 'template');
      write(cwd, 'test/widget_test.dart', 'Counter increments smoke test');
      write(cwd, 'android/app/build.gradle.kts', [
        'android {',
        '  namespace = "com.example.app"',
        '  defaultConfig { applicationId = "com.example.app" }',
        '  buildTypes { release { signingConfig = signingConfigs.getByName("debug") } }',
        '}',
      ].join('\n'));
      write(cwd, 'android/app/src/debug/AndroidManifest.xml',
        '<manifest><uses-permission android:name="android.permission.INTERNET"/></manifest>');
      write(cwd, 'android/app/src/main/AndroidManifest.xml',
        '<manifest><application android:label="Test" android:icon="@mipmap/ic_launcher"/></manifest>');
    } else {
      const offline = args.join(' ') === 'pub get' || args.includes('--target=lib/room_preview.dart');
      if (offline) {
        assert.notEqual(cwd, root);
        const load = (file) => fs.readFileSync(path.join(cwd, file), 'utf8');
        assert.equal(fs.existsSync(path.join(cwd, 'config/public.json')), false);
        assert.equal(fs.existsSync(path.join(cwd, 'android/key.properties')), false);
        assert.deepEqual(fs.readdirSync(path.join(cwd, 'lib'), { recursive: true })
          .filter(f => f.endsWith('.dart')).map(f => f.split(path.sep).join('/')).sort(),
        ['core/models.dart', 'room_preview.dart', 'ui/design.dart', 'ui/room_rank.dart', 'ui/room_visuals.dart']);
        assert.doesNotMatch(load('pubspec.yaml'), /supabase|purchases|agora|permission_handler/);
        assert.match(load('pubspec.yaml'), /uses-material-design: true/);
        assert.equal(load('assets/room/lotus.png'), 'assets/room/lotus.png');
        assert.equal(load('assets/brand/logo.png'), 'assets/brand/logo.png');
        assert.equal(load('android/app/src/main/res/drawable/snugglee_icon.png'), 'icon');
        assert.doesNotMatch(load('android/app/src/main/AndroidManifest.xml'), /uses-permission/);
        assert.match(load('android/app/src/debug/AndroidManifest.xml'), /INTERNET/);
        assert.doesNotMatch(load('android/app/src/main/kotlin/com/snugglee/app/MainActivity.kt'), /ANDROID_ID/);
      } else {
        assert.equal(cwd, root);
      }
      if (args[0] === 'build') write(cwd, 'build/app/outputs/flutter-apk/app-debug.apk', 'fixture');
    }
  }
  return { root, calls, run };
}

test('default is debug-only, isolated from local settings and template files', (t) => {
  const { root, run, calls } = fixture(t);
  write(root, 'config/public.json', 'malformed local file');
  preview([], root, run);
  assert.deepEqual(calls, [
    'create --platforms=android --org=com.snugglee --project-name=snugglee_flutter --no-pub .',
    'pub get --enforce-lockfile', 'analyze --no-pub', 'test --no-pub',
    'pub get', 'build apk --debug --target-platform=android-arm64 --no-pub --target=lib/room_preview.dart',
  ]);
  assert.equal(fs.readFileSync(path.join(root, 'lib/main.dart'), 'utf8'), 'keep app');
  assert.equal(fs.readFileSync(path.join(root, 'test/widget_test.dart'), 'utf8'), 'keep test');
  assert.match(fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8'), /RECORD_AUDIO/);
  assert.equal(fs.readFileSync(path.join(root, 'build/app/outputs/flutter-apk/app-debug.apk'), 'utf8'), 'fixture');
  const activity = 'android/app/src/main/kotlin/com/snugglee/app/MainActivity.kt';
  write(root, activity, 'user edit');
  calls.length = 0;
  write(root, 'config/public.json', JSON.stringify(config));
  preview(['--connected'], root, run);
  assert.deepEqual(calls, [
    'pub get --enforce-lockfile', 'analyze --no-pub', 'test --no-pub',
    'build apk --debug --target-platform=android-arm64 --no-pub --target=lib/main.dart --dart-define-from-file=config/public.json',
  ]);
  assert.equal(fs.readFileSync(path.join(root, activity), 'utf8'), 'user edit');
});

test('invalid mode, missing settings and unapproved keys fail before setup', (t) => {
  const { root, run, calls } = fixture(t);
  assert.throws(() => preview(['--release'], root, run), /Usage/);
  assert.throws(() => preview(['--connected'], root, run), /config\/public.json/);
  for (const extra of [{ PRIVATE: 'private' }, { SUPABASE_PUBLISHABLE_KEY: 'sb_secret_fake' },
    { GOOGLE_WEB_CLIENT_ID: 'REPLACE_WITH_EXAMPLE.apps.googleusercontent.com' }]) {
    write(root, 'config/public.json', JSON.stringify({ ...config, ...extra }));
    assert.throws(() => preview(['--connected'], root, run), /public client settings/);
  }
  assert.deepEqual(calls, []);
});

test('a failed check stops the build and an unrecognized host stays intact', (t) => {
  const { root, run, calls } = fixture(t);
  assert.throws(() => preview([], root, (args, dir) => {
    run(args, dir);
    if (args[0] === 'analyze') throw new Error('analyzer failed');
  }), /analyzer failed/);
  assert.equal(calls.at(-1), 'analyze --no-pub');
  const gradle = 'android/app/build.gradle.kts';
  write(root, gradle, 'custom gradle');
  assert.throws(() => preview([], root, run), /Verify the Snugglee host/);
  assert.equal(fs.readFileSync(path.join(root, gradle), 'utf8'), 'custom gradle');
});

test('offline reruns ignore any previous APK and never copy the main host keys', (t) => {
  const { root, run } = fixture(t);
  preview([], root, run);
  write(root, 'android/key.properties', 'fixture only');
  let temp;
  assert.throws(() => preview([], root, (args, dir) => {
    if (args[0] === 'build') {
      temp = dir;
      return;
    }
    run(args, dir);
  }), /did not produce/);
  assert.ok(temp && !fs.existsSync(temp));
});

test('full native check does not read or inject local service configuration', (t) => {
  const { root, run, calls } = fixture(t);
  write(root, 'config/public.json', 'invalid');
  preview(['--compile-only'], root, run);
  assert.equal(calls.at(-1), 'build apk --debug --target-platform=android-arm64 --no-pub --target=lib/main.dart');
  assert.equal(calls.some(args => args.includes('config/public.json')), false);
});
