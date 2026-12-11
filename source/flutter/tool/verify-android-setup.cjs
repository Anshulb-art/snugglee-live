const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),cp=require('node:child_process');
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'snugglee-android-check-'));
try {
 const app=path.join(fixture,'android/app');
 fs.mkdirSync(path.join(app,'src/main'),{recursive:true});
 fs.mkdirSync(path.join(fixture,'tool'),{recursive:true});
 fs.mkdirSync(path.join(fixture,'assets/brand'),{recursive:true});
 fs.copyFileSync(path.join(__dirname,'configure-android.cjs'),path.join(fixture,'tool/configure-android.cjs'));
 fs.writeFileSync(path.join(fixture,'assets/brand/app-icon.png'),'fixture only');
 fs.writeFileSync(path.join(app,'build.gradle.kts'),'android {\n namespace = "com.example.test"\n defaultConfig { applicationId = "com.example.test" }\n buildTypes { release { signingConfig = signingConfigs.getByName("debug") } }\n}');
 fs.writeFileSync(path.join(app,'src/main/AndroidManifest.xml'),'<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application android:label="test" android:icon="@mipmap/ic_launcher"><activity android:name=".MainActivity"/></application></manifest>');
 const run=()=>cp.execFileSync(process.execPath,[path.join(fixture,'tool/configure-android.cjs')],{stdio:'pipe'});
 run();
 const gradle=fs.readFileSync(path.join(app,'build.gradle.kts'),'utf8');
 const manifest=fs.readFileSync(path.join(app,'src/main/AndroidManifest.xml'),'utf8');
 run();
 assert.equal(fs.readFileSync(path.join(app,'build.gradle.kts'),'utf8'),gradle,'Repeated setup must not duplicate signing/build settings');
 assert.equal(fs.readFileSync(path.join(app,'src/main/AndroidManifest.xml'),'utf8'),manifest,'Repeated setup must not duplicate permissions');
 assert(!gradle.includes('signingConfigs.getByName("debug")'),'Release must not fall back to debug key');
 assert(gradle.includes('applicationId = "com.snugglee.app"'));
 assert(gradle.includes('applicationIdSuffix = ".flutterdev"'));
 assert(manifest.includes('android:allowBackup="false"'));
 const activity=fs.readFileSync(path.join(app,'src/main/kotlin/com/snugglee/app/MainActivity.kt'),'utf8');
 assert(activity.includes('editor.commit()'),'Pending gift key must commit before network request');
 console.log('Android setup fixture passed: idempotent configuration, original release identity, explicit signing, isolated debug package, persistent gift keys. Kotlin compilation remains unverified.');
} finally { fs.rmSync(fixture,{recursive:true,force:true}); }
