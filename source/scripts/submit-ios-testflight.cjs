const fs = require('node:fs');
const path = require('node:path');
const { selectBuild } = require('./download-ios-build.cjs');
const { command } = require('./build-ios.cjs');
try {
  const config = require('../app.config.js')({ config: require('../app.json').expo });
  const input = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'ios-testflight-build.json'), 'utf8').replace(/^\uFEFF/, ''));
  const { build } = selectBuild(input, config, 'ios-testflight');
  console.log('Upload this exact completed Snugglee build to App Store Connect/TestFlight: ' + build.id);
  console.log('This does not publish the app to the public App Store. Select the existing Snugglee App Store Connect record.');
  const result = command('npx', ['--yes', 'eas-cli@24.4.0', 'submit', '--platform', 'ios', '--profile', 'ios-testflight', '--id', build.id, '--wait']);
  if (result.error || result.status !== 0) throw Error('TestFlight upload did not complete. Check Apple credentials and the App Store Connect app record.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
