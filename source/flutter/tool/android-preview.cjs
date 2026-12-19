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

function prepareHost(root, run) {
  const android = path.join(root, 'android');
  // Do not write a Flutter template, example tests, or Kotlin stubs over a
  // developer's existing app. Configure a fresh host in isolation first.
  if (fs.existsSync(android)) return checkHost(root);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'snugglee-preview-'));
  try {
    run(['create', '--platforms=android', '--org=com.snugglee',
      '--project-name=snugglee_flutter', '--no-pub', '.'], temp);
    for (const relative of ['tool/configure-android.cjs', 'assets/brand/app-icon.png']) {
      const file = path.join(temp, relative);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.copyFileSync(path.join(root, relative), file);
    }
    execute(process.execPath, ['tool/configure-android.cjs'], temp);
    checkHost(temp);
    fs.cpSync(path.join(temp, 'android'), android, {
      recursive: true, force: false, errorOnExist: true,
    });
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

function preview(args, root = path.resolve(__dirname, '..'), run = flutter) {
  const connected = args.length === 1 && args[0] === '--connected';
  if (args.length && !connected) throw new Error('Usage: node tool/android-preview.cjs [--connected]');
  if (connected) checkConfig(root);
  const target = connected ? 'lib/main.dart' : 'lib/room_preview.dart';
  if (!fs.existsSync(path.join(root, target))) throw new Error(`Missing Flutter entry point ${target}`);
  prepareHost(root, run);
  run(['pub', 'get', '--enforce-lockfile'], root);
  run(['analyze', '--no-pub'], root);
  run(['test', '--no-pub'], root);
  run(['build', 'apk', '--debug', '--target-platform=android-arm64', '--no-pub', `--target=${target}`,
    ...(connected ? ['--dart-define-from-file=config/public.json'] : [])], root);
  const apk = 'build/app/outputs/flutter-apk/app-debug.apk';
  if (!fs.statSync(path.join(root, apk), { throwIfNoEntry: false })?.size) {
    throw new Error(`Flutter did not produce ${apk}`);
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
