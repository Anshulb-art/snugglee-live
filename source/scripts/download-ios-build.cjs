const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { inspectIPA, inspectSimulator } = require('./check-ios-build.cjs');
const root = path.resolve(__dirname, '..');
const profiles = { 'ios-simulator': { simulator: true, distribution: 'INTERNAL' }, 'ios-friends': { simulator: false, distribution: 'INTERNAL' }, 'ios-testflight': { simulator: false, distribution: 'STORE' } };
function selectBuild(input, config, expectedProfile) {
  const rows = Array.isArray(input) ? input : [input];
  if (rows.length !== 1) throw Error('Expected exactly one completed iOS build.');
  const build = rows[0], profile = profiles[build.buildProfile];
  if (build.status !== 'FINISHED' || build.platform !== 'IOS' || !profile) throw Error('This is not a completed standalone Snugglee iOS build.');
  if (expectedProfile && build.buildProfile !== expectedProfile) throw Error('The iOS build profile does not match the requested artifact.');
  if (build.distribution !== profile.distribution || build.isForIosSimulator !== profile.simulator) throw Error('Simulator/device distribution does not match the iOS profile.');
  if (build.app?.id !== config.extra?.eas?.projectId || build.appIdentifier !== config.ios.bundleIdentifier || build.appVersion !== config.version) throw Error('The iOS build has a different project, bundle identity or source version.');
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(build.id) || !/^\d+(?:\.\d+){0,2}$/.test(String(build.appBuildVersion))) throw Error('Missing iOS build ID or build number.');
  const url = new URL(build.artifacts?.applicationArchiveUrl || build.artifacts?.buildUrl || '');
  if (url.protocol !== 'https:' || url.username || url.password) throw Error('The iOS artifact must download over HTTPS.');
  return { build, profile, url };
}
async function fileHash(file) {
  const hash = crypto.createHash('sha256'); for await (const part of fs.createReadStream(file)) hash.update(part); return hash.digest('hex');
}
async function download(inputFile, expectedProfile) {
  // Resolve the same optional project override that EAS uses; never select a build
  // by "latest", which could silently choose another user's or an older build.
  const config = require('../app.config.js')({ config: require('../app.json').expo });
  const { build, profile, url } = selectBuild(JSON.parse(fs.readFileSync(inputFile, 'utf8').replace(/^\uFEFF/, '')), config, expectedProfile);
  const directory = path.join(root, 'IOS-BUILDS'); fs.mkdirSync(directory, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(directory, '.download-'));
  try {
    console.log('Downloading Snugglee ' + build.appVersion + ' (' + build.buildProfile + ')...');
    const response = await fetch(url, { signal: AbortSignal.timeout(30 * 60 * 1000) });
    if (!response.ok || !response.body || new URL(response.url).protocol !== 'https:') throw Error('iOS download failed. Retry DOWNLOAD-IOS-BUILD.cmd with the saved build JSON.');
    const extension = profile.simulator ? '.tar.gz' : '.ipa';
    const file = path.join(temporary, 'app' + extension), fd = fs.openSync(file, 'wx');
    let bytes = 0, nextProgress = 25 * 1024 * 1024; const hash = crypto.createHash('sha256');
    try {
      for await (const data of response.body) {
        bytes += data.byteLength; if (bytes > 2 * 1024 * 1024 * 1024) throw Error('Unexpected iOS artifact larger than 2 GB.');
        let offset = 0; while (offset < data.byteLength) { const written = fs.writeSync(fd, data, offset); if (!written) throw Error('Could not write iOS artifact.'); offset += written; }
        hash.update(data);
        if (bytes >= nextProgress) { console.log(Math.round(bytes / 1024 / 1024) + ' MB downloaded'); nextProgress += 25 * 1024 * 1024; }
      }
    } finally { fs.closeSync(fd); }
    const report = profile.simulator ? inspectSimulator(file, config, build.appBuildVersion) : inspectIPA(file, config, build.appBuildVersion);
    const name = `Snugglee-${build.appVersion}-${build.appBuildVersion}-${build.buildProfile}-${build.id.slice(0, 8)}${extension}`;
    const destination = path.join(directory, name), sha256 = hash.digest('hex');
    if (fs.existsSync(destination)) { if (await fileHash(destination) !== sha256) throw Error('A different archive already exists with this name. Keep it for inspection.'); }
    else fs.renameSync(file, destination);
    fs.writeFileSync(destination + '.verification.json', JSON.stringify({ ...report, file: name, sha256, buildId: build.id, buildProfile: build.buildProfile, verifiedAt: new Date().toISOString() }, null, 2) + '\n');
    console.log('\nVerified archive saved:\n' + destination);
    if (profile.simulator) console.log('Run on a Mac with Xcode Simulator using: npx --yes eas-cli@24.4.0 build:run --id ' + build.id);
    else if (build.buildProfile === 'ios-friends') console.log('Install through this EAS build page on an iPhone included in its provisioning profile:\nhttps://expo.dev/accounts/' + config.owner + '/projects/' + config.slug + '/builds/' + build.id);
    else console.log('This signed IPA is for App Store Connect/TestFlight. Upload it with SUBMIT-IOS-TESTFLIGHT.cmd; it cannot be installed directly like an Android APK.');
    return destination;
  } finally { fs.rmSync(temporary, { recursive: true, force: true }); }
}
if (require.main === module) download(path.resolve(process.argv[2] || path.join(root, 'ios-friends-build.json')), process.argv[3]).catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { profiles, selectBuild, download };
