const fs = require('node:fs');
const path = require('node:path');

function verifyPrebuild(root, environment = process.env) {
  const gradle = fs.readFileSync(path.join(root,'android/app/build.gradle'),'utf8');
  const manifest = fs.readFileSync(path.join(root,'android/app/src/main/AndroidManifest.xml'),'utf8');
  const properties = fs.readFileSync(path.join(root,'android/gradle.properties'),'utf8');
  if (!gradle.includes('export:embed') || !gradle.includes('Snugglee: Agora audio-only build')) {
    throw new Error('Android generation is incomplete: embedded JavaScript or voice configuration is missing.');
  }
  if (!manifest.includes('android:allowBackup="false"')) throw new Error('Android account-data backup must be disabled.');
  const version = JSON.parse(fs.readFileSync(path.join(root,'app.json'),'utf8')).expo.version;
  if (!gradle.includes('versionName "'+version+'"')) throw new Error('Android generation has the wrong app version.');
  if (!manifest.includes('android:launchMode="singleTop"')) throw new Error('Android billing activity configuration is incomplete.');
  for (const key of ['android.compileSdkVersion', 'android.targetSdkVersion']) {
    const line = properties.split(/\r?\n/).find(value => value.startsWith(key+'='));
    if (!line || Number(line.split('=')[1]) < 36) throw new Error('Play release requires '+key+' >= 36.');
  }
  const expected = environment.SNUGGLEE_ANDROID_ARCHITECTURES;
  if (expected && !properties.split(/\r?\n/).includes('reactNativeArchitectures='+expected)) {
    throw new Error('Android CPU selection does not match the build profile.');
  }
  return true;
}

// Read ZIP directory metadata only; never extract files or decompress untrusted entries.
function entriesOf(file) {
  const fd = fs.openSync(file,'r');
  try {
    const size = fs.fstatSync(fd).size;
    if(size<22)throw new Error('Artifact is not a complete APK/AAB ZIP.');
    const length = Math.min(size,65557), tail = Buffer.alloc(length);
    fs.readSync(fd,tail,0,length,size-length);
    let end=-1;
    for(let i=length-22;i>=0;i--) if(tail.readUInt32LE(i)===0x06054b50 && i+22+tail.readUInt16LE(i+20)===length){end=i;break;}
    if(end<0)throw new Error('Artifact ZIP directory is missing.');
    const count=tail.readUInt16LE(end+10), directorySize=tail.readUInt32LE(end+12), offset=tail.readUInt32LE(end+16);
    if(tail.readUInt16LE(end+4)!==0 || tail.readUInt16LE(end+6)!==0 || count===65535 || offset===0xffffffff || directorySize===0xffffffff) {
      throw new Error('Multi-disk or ZIP64 artifacts need Android APK Analyzer.');
    }
    if(directorySize>64*1024*1024 || offset+directorySize>size-length+end)throw new Error('Invalid artifact ZIP directory.');
    const directory=Buffer.alloc(directorySize);fs.readSync(fd,directory,0,directorySize,offset);
    const entries=[];let cursor=0;
    for(let i=0;i<count;i++){
      if(cursor+46>directory.length || directory.readUInt32LE(cursor)!==0x02014b50)throw new Error('Truncated artifact ZIP entry.');
      const nameLength=directory.readUInt16LE(cursor+28), extra=directory.readUInt16LE(cursor+30), comment=directory.readUInt16LE(cursor+32);
      const next=cursor+46+nameLength+extra+comment;
      if(next>directory.length)throw new Error('Truncated artifact filename.');
      entries.push({name:directory.toString('utf8',cursor+46,cursor+46+nameLength),compressedBytes:directory.readUInt32LE(cursor+20),bytes:directory.readUInt32LE(cursor+24)});
      cursor=next;
    }
    return {size,entries};
  } finally {fs.closeSync(fd);}
}

function inspectArtifact(file, expectedArchitectures) {
  const {size,entries}=entriesOf(file);
  const bundle=entries.find(entry=>/^(base\/)?assets\/index\.android\.bundle$/.test(entry.name));
  if(!bundle?.bytes)throw new Error('Standalone artifact has no embedded index.android.bundle. Do not install it as a standalone app.');
  if(!entries.some(entry=>/^(base\/)?manifest\/AndroidManifest.xml$|^AndroidManifest.xml$/.test(entry.name)))throw new Error('Artifact is missing its Android manifest.');
  const architectures=[...new Set(entries.flatMap(entry=>entry.name.match(/^(?:base\/)?lib\/([^/]+)\/[^/]+\.so$/)?.[1] || []))].sort();
  if(!architectures.length)throw new Error('Artifact has no native Android libraries.');
  if(expectedArchitectures && architectures.join(',')!==expectedArchitectures.split(',').sort().join(','))throw new Error('Artifact architectures do not match the requested build.');
  const category = pattern=>entries.filter(entry=>pattern.test(entry.name)).reduce((sum,entry)=>sum+entry.compressedBytes,0);
  return {file:path.basename(file),fileBytes:size,embeddedBundleBytes:bundle.bytes,architectures,
    storedNativeBytes:category(/^(base\/)?lib\//),storedAssetBytes:category(/^(base\/)?assets\//),
    storedDexBytes:category(/(^|\/)classes\d*\.dex$/)};
}
function collectArtifacts(directory) {
  if(!fs.existsSync(directory))return [];
  return fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{
    const file=path.join(directory,entry.name);
    return entry.isDirectory()?collectArtifacts(file):/\.(apk|aab)$/.test(entry.name)?[file]:[];
  });
}
if(require.main===module){
  try {
    const command=process.argv[2], root=path.resolve(__dirname,'..');
    if(command==='inspect'){
      if(!process.argv[3])throw new Error('Usage: node scripts/check-android-build.cjs inspect path-to-app.apk');
      console.log(JSON.stringify(inspectArtifact(path.resolve(process.argv[3])),null,2));
    }else if(process.env.EAS_BUILD_PLATFORM==='android'){
      if(command==='prebuild'){verifyPrebuild(root);console.log('Android native configuration verified.');}
      else if(command==='artifact' && process.env.EAS_BUILD_PROFILE!=='development'){
        const files=collectArtifacts(path.join(root,'android/app/build/outputs')).filter(file=>/[\\/]release[\\/]/.test(file));
        if(!files.length)throw new Error('No standalone release APK/AAB was found after the Android build.');
        for(const file of files)console.log(JSON.stringify(inspectArtifact(file,process.env.SNUGGLEE_ANDROID_ARCHITECTURES),null,2));
      }
    }
  }catch(error){console.error(error.message);process.exitCode=1;}
}
module.exports={verifyPrebuild,entriesOf,inspectArtifact};
