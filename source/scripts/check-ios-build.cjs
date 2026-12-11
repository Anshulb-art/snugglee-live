const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { spawnSync } = require('node:child_process');
const { entriesOf } = require('./check-android-build.cjs');

function parsePlist(bytes) {
  if (bytes.subarray(0, 8).toString() === 'bplist00') return require('bplist-parser').parseBuffer(bytes)[0];
  return require('@expo/plist').default.parse(bytes.toString('utf8'));
}
function appInfo(info, config, buildNumber) {
  if (info.CFBundleIdentifier !== config.ios.bundleIdentifier) throw Error('iOS artifact has a different bundle identifier.');
  if (info.CFBundleShortVersionString !== config.version) throw Error('iOS artifact has a different app version.');
  if (buildNumber != null && String(info.CFBundleVersion) !== String(buildNumber)) throw Error('iOS artifact has a different build number.');
  if (!/^[\w .-]+$/.test(info.CFBundleExecutable || '')) throw Error('iOS artifact executable is missing or invalid.');
  if (!info.NSMicrophoneUsageDescription || !(info.UIBackgroundModes || []).includes('audio')) throw Error('iOS voice permissions or background audio mode are missing.');
  if (!(info.CFBundleURLTypes || []).some(row => row.CFBundleURLSchemes?.includes('snugglee'))) throw Error('iOS sign-in and room callback scheme is missing.');
  return { bundleIdentifier: info.CFBundleIdentifier, appVersion: info.CFBundleShortVersionString, buildNumber: String(info.CFBundleVersion), executable: info.CFBundleExecutable };
}

// Read only one bounded ZIP entry. Nothing from an IPA is extracted to disk.
function readZipEntry(file, name) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size, tail = Buffer.alloc(Math.min(size, 65557));
    fs.readSync(fd, tail, 0, tail.length, size - tail.length);
    let end = -1;
    for (let i = tail.length - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50 && i + 22 + tail.readUInt16LE(i + 20) === tail.length) { end = i; break; }
    if (end < 0) throw Error('Incomplete IPA ZIP directory.');
    const directorySize = tail.readUInt32LE(end + 12), offset = tail.readUInt32LE(end + 16);
    if (directorySize > 64 * 1024 * 1024 || offset + directorySize > size - tail.length + end) throw Error('Invalid IPA directory.');
    const directory = Buffer.alloc(directorySize); fs.readSync(fd, directory, 0, directory.length, offset);
    for (let cursor = 0; cursor < directory.length;) {
      if (cursor + 46 > directory.length || directory.readUInt32LE(cursor) !== 0x02014b50) throw Error('Invalid IPA ZIP entry.');
      const length = directory.readUInt16LE(cursor + 28), next = cursor + 46 + length + directory.readUInt16LE(cursor + 30) + directory.readUInt16LE(cursor + 32);
      if (next > directory.length) throw Error('Truncated IPA directory entry.');
      const entryName = directory.toString('utf8', cursor + 46, cursor + 46 + length);
      if (entryName === name) {
        const method = directory.readUInt16LE(cursor + 10), compressed = directory.readUInt32LE(cursor + 20), bytes = directory.readUInt32LE(cursor + 24), local = directory.readUInt32LE(cursor + 42);
        if (directory.readUInt16LE(cursor + 8) & 1 || compressed > 1024 * 1024 || bytes > 1024 * 1024 || ![0, 8].includes(method)) throw Error('Invalid or oversized IPA property list.');
        const header = Buffer.alloc(30); fs.readSync(fd, header, 0, 30, local);
        if (header.readUInt32LE(0) !== 0x04034b50) throw Error('Invalid IPA local header.');
        const start = local + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
        if (start + compressed > offset) throw Error('Invalid IPA property list range.');
        const data = Buffer.alloc(compressed); fs.readSync(fd, data, 0, compressed, start);
        const result = method === 8 ? zlib.inflateRawSync(data, { maxOutputLength: 1024 * 1024 }) : data;
        if (result.length !== bytes) throw Error('Incomplete IPA property list.');
        return result;
      }
      cursor = next;
    }
    throw Error('IPA property list was not found.');
  } finally { fs.closeSync(fd); }
}
function inspectIPA(file, config, buildNumber) {
  const { size, entries } = entriesOf(file);
  const infoEntries = entries.filter(entry => /^Payload\/[^/]+\.app\/Info\.plist$/.test(entry.name));
  if (infoEntries.length !== 1) throw Error('Expected exactly one iOS application in the IPA.');
  const prefix = infoEntries[0].name.slice(0, -'Info.plist'.length);
  const metadata = appInfo(parsePlist(readZipEntry(file, infoEntries[0].name)), config, buildNumber);
  for (const name of ['main.jsbundle', metadata.executable, '_CodeSignature/CodeResources', 'embedded.mobileprovision']) {
    if (!entries.find(entry => entry.name === prefix + name)?.bytes) throw Error('iOS artifact is missing ' + name + '.');
  }
  return { ...metadata, fileBytes: size, artifactType: 'device-ipa', embeddedBundleBytes: entries.find(entry => entry.name === prefix + 'main.jsbundle').bytes, note: 'Archive identity, embedded bundle and signing files checked. Apple signature validity and device launch still require installation testing.' };
}
function tar(args) {
  const result = spawnSync('tar', args, { encoding: null, timeout: 120000, maxBuffer: 16 * 1024 * 1024 });
  if (result.error?.code === 'ENOENT') throw Error('Install tar (included with macOS and current Windows) to inspect the simulator archive.');
  if (result.error || result.status !== 0) throw Error('The simulator archive could not be inspected with tar.');
  return result.stdout;
}
function inspectSimulator(file, config, buildNumber) {
  const names = tar(['-tzf', file]).toString('utf8').split(/\r?\n/).filter(Boolean);
  const infoNames = names.filter(name => /^(?:\.\/)?(?:[^/]+\/)*[^/]+\.app\/Info\.plist$/.test(name) && !name.includes('/Frameworks/') && !name.includes('/PlugIns/'));
  if (infoNames.length !== 1) throw Error('Expected exactly one simulator application.');
  const infoName = infoNames[0];
  if (infoName.startsWith('-') || infoName.split('/').includes('..')) throw Error('Unsafe simulator application path.');
  const metadata = appInfo(parsePlist(tar(['-xOzf', file, '--', infoName])), config, buildNumber);
  const prefix = infoName.slice(0, -'Info.plist'.length);
  for (const name of ['main.jsbundle', metadata.executable]) if (!names.includes(prefix + name)) throw Error('Simulator artifact is missing ' + name + '.');
  return { ...metadata, fileBytes: fs.statSync(file).size, artifactType: 'simulator-app', note: 'Archive identity and embedded bundle checked. Run on a Mac with Xcode Simulator; this archive cannot install on an iPhone.' };
}
function verifyPrebuild(root) {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
  const project = fs.readdirSync(path.join(root, 'ios')).find(name => name.endsWith('.xcodeproj'));
  if (!project) throw Error('Generated iOS project is missing.');
  const target = project.replace(/\.xcodeproj$/, '');
  const info = parsePlist(fs.readFileSync(path.join(root, 'ios', target, 'Info.plist')));
  if (!info.NSMicrophoneUsageDescription || !info.UIBackgroundModes?.includes('audio')) throw Error('Generated iOS microphone/background audio configuration is incomplete.');
  if (!info.CFBundleURLTypes?.some(row => row.CFBundleURLSchemes?.includes('snugglee'))) throw Error('Generated iOS callback scheme is missing.');
  const entitlements = parsePlist(fs.readFileSync(path.join(root, 'ios', target, target + '.entitlements')));
  if (!entitlements['com.apple.developer.applesignin']?.includes('Default')) throw Error('Sign in with Apple entitlement is missing.');
  for (const domain of config.ios.associatedDomains) if (!entitlements['com.apple.developer.associated-domains']?.includes(domain)) throw Error('iOS associated domain is missing.');
  if (!entitlements['aps-environment']) throw Error('Push notification entitlement is missing.');
  const projectFile = fs.readFileSync(path.join(root, 'ios', project, 'project.pbxproj'), 'utf8');
  if (!projectFile.includes(config.ios.bundleIdentifier) || !projectFile.includes('react-native-xcode.sh')) throw Error('iOS identity or embedded JavaScript build phase is missing.');
  return { bundleIdentifier: config.ios.bundleIdentifier, microphone: true, backgroundAudio: true, appleSignIn: true, universalLinks: true, pushEntitlement: true };
}
function run(command, root = path.resolve(__dirname, '..')) {
  if (command === 'prebuild') console.log(JSON.stringify(verifyPrebuild(root)));
  // EAS uploads native archives before its success hook. Download-time verification
  // handles the exact EAS artifact, rather than guessing a temporary Xcode path.
  else if (command === 'artifact') console.log('iOS native build completed. Verify the downloaded archive with scripts/download-ios-build.cjs.');
  else if (command === 'inspect') {
    const file = path.resolve(process.argv[3] || '');
    const config = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
    console.log(JSON.stringify(file.endsWith('.ipa') ? inspectIPA(file, config) : inspectSimulator(file, config), null, 2));
  } else throw Error('Use prebuild, artifact or inspect <file.ipa|file.tar.gz>.');
}
if (require.main === module) { try { run(process.argv[2]); } catch (error) { console.error(error.message); process.exitCode = 1; } }
module.exports = { parsePlist, appInfo, inspectIPA, inspectSimulator, verifyPrebuild, run };
