const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const modes = { simulator: 'ios-simulator', friends: 'ios-friends', testflight: 'ios-testflight' };
function command(program, args, options = {}) {
  // Every argument is a fixed command or a validated profile/build ID. No shell
  // input, credentials or filesystem path is interpolated from user input.
  const windows = process.platform === 'win32';
  return spawnSync(windows ? 'cmd.exe' : program, windows ? ['/d', '/s', '/c', [program, ...args].join(' ')] : args, { cwd: root, env: { ...process.env, EAS_NO_VCS: '1', EAS_PROJECT_ROOT: root }, stdio: 'inherit', ...options });
}
function requireSuccess(result, message) { if (result.error || result.status !== 0) throw Error(message); }
async function main(mode) {
  const profile = modes[mode]; if (!profile) throw Error('Usage: node scripts/build-ios.cjs simulator|friends|testflight');
  const config = require('../app.json').expo;
  if (config.version !== require('../package.json').version) throw Error('App and package versions do not match.');
  console.log('Snugglee ' + config.version + ' — ' + profile + ' — ' + config.ios.bundleIdentifier);
  console.log(mode === 'simulator' ? 'Standalone simulator build. Run it on a Mac with Xcode; it does not install on an iPhone.' : 'Apple Developer membership and signing credentials are required in addition to Expo sign-in.');
  requireSuccess(command('npm', ['ci']), 'Dependency installation failed.');
  const eas = ['--yes', 'eas-cli@24.4.0'];
  if (command('npx', [...eas, 'whoami']).status !== 0) requireSuccess(command('npx', [...eas, 'login']), 'Expo sign-in did not complete.');
  if (mode !== 'simulator') {
    if (mode === 'friends') console.log('Register each test iPhone first with REGISTER-IOS-DEVICE.cmd. Select those devices in the provisioning setup below.');
    // Setup remains interactive so first-time Apple login, 2FA and the correct
    // existing team/bundle can be selected before the JSON/noninteractive build.
    requireSuccess(command('npx', [...eas, 'credentials:configure-build', '--platform', 'ios', '--profile', profile]), 'Apple signing setup did not complete. Keep the existing Snugglee bundle identity and select your Apple team.');
  }
  const resultFile = path.join(root, profile + '-build.json'), fd = fs.openSync(resultFile, 'w');
  try { requireSuccess(command('npx', [...eas, 'build', '--platform', 'ios', '--profile', profile, '--wait', '--non-interactive', '--json'], { stdio: ['inherit', fd, 'inherit'] }), 'The iOS cloud build did not finish. Read the EAS error above; a partial JSON file is not an app.'); }
  finally { fs.closeSync(fd); }
  await require('./download-ios-build.cjs').download(resultFile, profile);
}
if (require.main === module) main(process.argv[2]).catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { modes, command };
