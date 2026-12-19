'use strict';

// The default APK uses only the room preview entry point. Production signing,
// distribution and database changes are outside this command.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

function execute(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed (${result.signal ?? result.status})`);
  }
}

function flutter(args, cwd) {
  // Windows supplies flutter.bat. Only literal flags and relative paths from
  // this file enter the command string. User paths travel through cwd.
  if (process.platform === 'win32') {
    execute('cmd.exe', ['/d', '/c', 'flutter.bat', ...args], cwd);
  } else {
    execute('flutter', args, cwd);
  }
}

function checkConfig(root) {
  let config;
  try {
    config = JSON.parse(fs.readFileSync(path.join(root, 'config/public.json'), 'utf8'));
  } catch {
    throw new Error('Connected builds require a local config/public.json. See config/public.example.json.');
  }
  const publicValues = {
    SUPABASE_URL: /^https:\/\/[a-z\d.-]+(?::\d+)?\/?$/i,
    SUPABASE_PUBLISHABLE_KEY: /^sb_publishable_[\w-]+$/,
    GOOGLE_WEB_CLIENT_ID: /^[\w-]+\.apps\.googleusercontent\.com$/,
    REVENUECAT_ANDROID_KEY: /^goog_[\w-]+$/,
  };
  if (!config || typeof config !== 'object' ||
      !config.SUPABASE_URL || !config.SUPABASE_PUBLISHABLE_KEY || !config.GOOGLE_WEB_CLIENT_ID ||
      Object.entries(config).some(([key, value]) =>
        !Object.hasOwn(publicValues, key) || typeof value !== 'string' ||
        !publicValues[key].test(value) || /REPLACE_WITH|YOUR_EXISTING|sb_secret_|GOCSPX-/.test(value))) {
    throw new Error('Use only public client settings in config/public.json. Check the example and replace placeholders.');
  }
}

function checkHost(project) {
  const gradle = path.join(project, 'android/app/build.gradle.kts');
  if (!fs.existsSync(gradle)) throw new Error('Incomplete Android project. Check android/app/build.gradle.kts.');
  const source = fs.readFileSync(gradle, 'utf8');
  if (!/applicationId\s*=\s*"com\.snugglee\.app"/.test(source) ||
      !/debug\s*\{[^}]*applicationIdSuffix\s*=\s*"\.flutterdev"/.test(source) ||
      !source.includes('signingConfigs.getByName("snuggleeRelease")') ||
      source.includes('signingConfigs.getByName("debug")')) {
    throw new Error('Verify the Snugglee host and run node tool/configure-android.cjs before building. Expected isolated .flutterdev debug signing.');
  }
}

const apk = 'build/app/outputs/flutter-apk/app-debug.apk';

function copy(root, dest, relative) {
  const file = path.join(dest, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.copyFileSync(path.join(root, relative), file);
}

// Generate a clean Android host before loading plugins. Never copy native
// build outputs, local signing keys or private config into the offline app.
function prepareHost(root, temp, run, connected) {
  const android = path.join(root, 'android');
  if (fs.existsSync(android)) {
    checkHost(root);
    if (connected) return;
  }
  run(['create', '--platforms=android', '--org=com.snugglee',
    '--project-name=snugglee_flutter', '--no-pub', '.'], temp);
  for (const relative of ['tool/configure-android.cjs', 'assets/brand/app-icon.png']) {
    copy(root, temp, relative);
  }
  execute(process.execPath, ['tool/configure-android.cjs'], temp);
  checkHost(temp);
  if (!fs.existsSync(android)) {
    fs.cpSync(path.join(temp, 'android'), android, {
      recursive: true, force: false, errorOnExist: true,
    });
  }
}

function isolateRoom(root, temp) {
  const native = path.join(temp, 'android/app/src/main');
  // Keep the Flutter development engine's INTERNET permission in debug.
  const manifest = path.join(native, 'AndroidManifest.xml');
  fs.writeFileSync(manifest, fs.readFileSync(manifest, 'utf8')
    .replace(/<uses-permission\b[^>]*\/>/g, ''));
  fs.writeFileSync(path.join(native, 'kotlin/com/snugglee/app/MainActivity.kt'),
    'package com.snugglee.app\nimport io.flutter.embedding.android.FlutterActivity\nclass MainActivity : FlutterActivity()\n');
  fs.rmSync(path.join(temp, 'lib'), { recursive: true, force: true });
  for (const file of ['lib/room_preview.dart', 'lib/core/models.dart', 'lib/ui/design.dart',
    'lib/ui/room_visuals.dart', 'lib/ui/room_rank.dart', 'assets/brand/logo.png']) {
    copy(root, temp, file);
  }
  fs.cpSync(path.join(root, 'assets/room'), path.join(temp, 'assets/room'), { recursive: true });
  fs.writeFileSync(path.join(temp, 'pubspec.yaml'), `name: snugglee_flutter
publish_to: none
version: 4.0.0-dev.1+15
environment:
  sdk: '>=3.9.0 <4.0.0'
dependencies:
  flutter:
    sdk: flutter
flutter:
  uses-material-design: true
  assets:
    - assets/room/
    - assets/brand/logo.png
`);
}

function preview(args, root = path.resolve(__dirname, '..'), run = flutter) {
  const compileOnly = args.length === 1 && args[0] === '--compile-only';
  const connected = compileOnly || (args.length === 1 && args[0] === '--connected');
  if (args.length && !connected) throw new Error('Usage: node tool/android-preview.cjs [--connected|--compile-only]');
  if (connected && !compileOnly) checkConfig(root);
  const target = connected ? 'lib/main.dart' : 'lib/room_preview.dart';
  if (!fs.existsSync(path.join(root, target))) throw new Error(`Missing Flutter entry point ${target}`);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'snugglee-preview-'));
  try {
    prepareHost(root, temp, run, connected);
    run(['pub', 'get', '--enforce-lockfile'], root);
    run(['analyze', '--no-pub'], root);
    run(['test', '--no-pub'], root);
    if (!connected) {
      isolateRoom(root, temp);
      run(['pub', 'get'], temp);
    }
    const project = connected ? root : temp;
    run(['build', 'apk', '--debug', '--target-platform=android-arm64', '--no-pub', `--target=${target}`,
      ...(connected && !compileOnly ? ['--dart-define-from-file=config/public.json'] : [])], project);
    if (!fs.statSync(path.join(project, apk), { throwIfNoEntry: false })?.size) {
      throw new Error(`Flutter did not produce ${apk}`);
    }
    if (!connected) copy(temp, root, apk);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
  if (compileOnly) {
    console.log('Full native client compiled with no service configuration. Do not distribute.');
    return;
  }
  console.log(`Snugglee ${connected ? 'connected' : 'offline'} debug APK: ${apk}`);
}

module.exports = { preview };
if (require.main === module) {
  try {
    preview(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
