const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {inspectArtifact}=require('../scripts/check-android-build.cjs');
const root=path.resolve(__dirname,'..');
test('standalone build uses embedded-release mode and existing configured environment',()=>{
 const {build}=require('../eas.json');
 assert.equal(build.preview.developmentClient,false);assert.equal(build.preview.android.buildType,'apk');
 assert.equal(build.preview.environment,'development');assert.equal(build.preview.autoIncrement,true);
 assert.equal(build.preview.env.SNUGGLEE_ANDROID_ARCHITECTURES,'arm64-v8a');
 assert.equal(build['preview-universal'].extends,'preview');assert.equal(build.production.android.buildType,'app-bundle');
 const cmd=fs.readFileSync(path.join(root,'BUILD-ANDROID.cmd'),'utf8');
 assert.match(cmd,/set "EAS_NO_VCS=1"/);assert.match(cmd,/set "EAS_PROJECT_ROOT=%CD%"/);
 assert.match(cmd,/--profile friends/);assert.doesNotMatch(cmd,/--profile development/);
});
test('cloud upload excludes private configuration and generated files while keeping entry and build hooks',()=>{
 const ignore=require('ignore')().add(fs.readFileSync(path.join(root,'.easignore'),'utf8'));
 for(const name of ['.env','.env.local','ops/server.env','android/app/build.gradle','tests/android-release.test.cjs','diagnostics/private.log','supabase/functions/index.ts','sample.apk'])assert.equal(ignore.ignores(name),true,name);
 for(const name of ['App.tsx','AppContent.tsx','app.json','app.config.js','package-lock.json','scripts/prepare-dependencies.cjs','scripts/check-android-build.cjs','assets/entrances/atlases/jet-v2.png','plugins/withAndroidArchitectures.js'])assert.equal(ignore.ignores(name),false,name);
});
test('cloud config fails early when required public service settings are absent',()=>{
 const configure=require('../app.config.js');
 const names=['EAS_BUILD','EXPO_PUBLIC_SUPABASE_URL','EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY','EXPO_PUBLIC_AGORA_APP_ID'];
 const before=Object.fromEntries(names.map(n=>[n,process.env[n]]));
 try{
  process.env.EAS_BUILD='true';for(const name of names.slice(1))delete process.env[name];
  assert.throws(()=>configure({config:{}}),/Build configuration is incomplete/);
  for(const name of names.slice(1))process.env[name]='test-setting';
  assert.doesNotThrow(()=>configure({config:require('../app.json').expo}));
 }finally{for(const name of names)if(before[name]===undefined)delete process.env[name];else process.env[name]=before[name];}
});
function zipFixture(entries) {
 // Metadata fixture: no extraction/decompression is used by the checker.
 const headers=entries.map(([name,bytes])=>{
  const n=Buffer.from(name),h=Buffer.alloc(46);h.writeUInt32LE(0x02014b50);h.writeUInt32LE(bytes,20);h.writeUInt32LE(bytes,24);h.writeUInt16LE(n.length,28);
  return Buffer.concat([h,n]);
 });
 const dir=Buffer.concat(headers),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(dir.length,12);
 return Buffer.concat([dir,end]);
}
test('artifact check rejects absent JavaScript and wrong CPUs and reports stored size',t=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'snugglee-apk-'));t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
 const file=path.join(directory,'app.apk'),base=[['AndroidManifest.xml',20],['lib/arm64-v8a/libreactnative.so',100]];
 fs.writeFileSync(file,zipFixture(base));assert.throws(()=>inspectArtifact(file),/no embedded/);
 fs.writeFileSync(file,zipFixture([...base,['assets/index.android.bundle',200],['classes.dex',300]]));
 const report=inspectArtifact(file,'arm64-v8a');assert.equal(report.embeddedBundleBytes,200);assert.equal(report.storedNativeBytes,100);assert.deepEqual(report.architectures,['arm64-v8a']);
 assert.throws(()=>inspectArtifact(file,'x86_64'),/architectures/);
 fs.writeFileSync(file,Buffer.from('truncated'));assert.throws(()=>inspectArtifact(file),/complete APK/);
});
test('friends downloader rejects old, failed or development builds before downloading',()=>{
 const {selectBuild}=require('../scripts/download-friends-apk.cjs'),config=require('../app.json').expo;
 const build={id:'12345678-1234-1234-1234-123456789012',platform:'ANDROID',status:'FINISHED',buildProfile:'friends',distribution:'INTERNAL',app:{id:config.extra.eas.projectId},appIdentifier:config.android.package,appVersion:config.version,appBuildVersion:'4',artifacts:{applicationArchiveUrl:'https://example.test/app.apk'}};
 assert.equal(selectBuild([build],config).build,build);
 for(const change of [{buildProfile:'development'},{appVersion:'3.8.2'},{status:'ERRORED'},{app:{id:'wrong'}},{appIdentifier:'wrong'}])assert.throws(()=>selectBuild([{...build,...change}],config));
 const friends=require('../eas.json').build.friends;assert.equal(friends.android.gradleCommand,':app:assembleRelease');assert.equal(friends.env.SNUGGLEE_ANDROID_ARCHITECTURES,'armeabi-v7a,arm64-v8a');
});
