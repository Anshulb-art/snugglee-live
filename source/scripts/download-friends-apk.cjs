const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {inspectArtifact} = require('./check-android-build.cjs');
const root = path.resolve(__dirname, '..');
function selectBuild(input, config) {
  const rows = Array.isArray(input) ? input : [input];
  if (rows.length !== 1) throw Error('Expected the result of exactly one Android build.');
  const build = rows[0];
  if (build.status !== 'FINISHED') throw Error('The cloud build has not finished successfully. No APK was downloaded.');
  if (build.platform !== 'ANDROID' || build.buildProfile !== 'friends' || build.distribution !== 'INTERNAL') throw Error('This is not the friends APK build. Do not share a development client.');
  if (build.app?.id !== config.extra.eas.projectId || build.appIdentifier !== config.android.package || build.appVersion !== config.version) throw Error('The completed build does not match this Snugglee source version and project.');
  if (!/^[0-9a-f-]{36}$/i.test(build.id) || !/^\d+$/.test(String(build.appBuildVersion))) throw Error('The build result is missing its Android version code or build ID.');
  const url = new URL(build.artifacts?.applicationArchiveUrl || build.artifacts?.buildUrl || '');
  if (url.protocol !== 'https:') throw Error('The APK download must use HTTPS.');
  return {build, url};
}
async function download(inputFile) {
  const config = require('../app.json').expo;
  const {build,url} = selectBuild(JSON.parse(fs.readFileSync(inputFile,'utf8').replace(/^\uFEFF/,'')),config);
  const directory = path.join(root,'FRIENDS-APK');
  fs.mkdirSync(directory,{recursive:true});
  const temporary = fs.mkdtempSync(path.join(directory,'.download-'));
  try {
    console.log('Downloading the completed Snugglee '+build.appVersion+' APK...');
    const response = await fetch(url,{signal:AbortSignal.timeout(30*60*1000)});
    if (!response.ok || !response.body || new URL(response.url).protocol !== 'https:') throw Error('APK download failed. Run DOWNLOAD-FRIENDS-APK.cmd to retry.');
    const file = path.join(temporary,'app.apk'), fd=fs.openSync(file,'wx');
    let bytes=0,nextProgress=25*1024*1024;
    const hash=crypto.createHash('sha256');
    try {
      for await (const data of response.body) {
        bytes+=data.byteLength;
        if(bytes>1024*1024*1024)throw Error('Unexpected APK larger than 1 GB. Stop and inspect the cloud build.');
        let offset=0;while(offset<data.byteLength){const written=fs.writeSync(fd,data,offset);if(!written)throw Error("Could not write APK to disk.");offset+=written;}hash.update(data);
        if(bytes>=nextProgress){console.log(Math.round(bytes/1024/1024)+' MB downloaded');nextProgress+=25*1024*1024;}
      }
    } finally {fs.closeSync(fd);}
    const report=inspectArtifact(file,'armeabi-v7a,arm64-v8a');
    const name=`Snugglee-${build.appVersion}-${build.appBuildVersion}-${build.id.slice(0,8)}.apk`;
    const destination=path.join(directory,name);
    const sha256=hash.digest('hex');
    if(fs.existsSync(destination)){
      const existing=crypto.createHash('sha256').update(fs.readFileSync(destination)).digest('hex');
      if(existing!==sha256)throw Error('A different file already exists with this APK name. Keep it for inspection.');
    }else fs.renameSync(file,destination);
    fs.writeFileSync(destination+'.verification.json',JSON.stringify({...report,file:name,sha256,appVersion:build.appVersion,versionCode:build.appBuildVersion,buildId:build.id,buildProfile:build.buildProfile,verifiedAt:new Date().toISOString(),note:'Embedded bundle and CPU checks passed. Device launch, sign-in and live-room testing are still required.'},null,2)+'\n');
    console.log('\nAPK READY TO INSTALL AND SHARE:\n'+destination+'\n\nInstall this exact file, then tap Snugglee. No Metro or QR code is needed.\nTurn off phone Wi-Fi and open it using mobile data for the first test.');
    return destination;
  } finally {fs.rmSync(temporary,{recursive:true,force:true});}
}
if(require.main===module)download(path.resolve(process.argv[2] || path.join(root,'friends-build.json'))).catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={selectBuild};
