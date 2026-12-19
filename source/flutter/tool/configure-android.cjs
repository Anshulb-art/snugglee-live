const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),android=path.join(root,'android');
if(!fs.existsSync(path.join(android,'app','build.gradle.kts')))throw Error('Run SETUP-FLUTTER.cmd first with a current stable Flutter SDK.');
// Agora and its Iris bridge use API 31, below the AndroidX libraries linked by Flutter.
// Set their compile SDK before Android Gradle Plugin finalizes the variant.
// Leave the package cache, target SDK, min SDK and all other modules intact.
const rootBuild = path.join(android, 'build.gradle.kts');
if (fs.existsSync(rootBuild)) {
 const hook = 'apply(from = "snugglee-agora.gradle")';
 const script = fs.readFileSync(rootBuild, 'utf8');
 if (!script.includes(hook)) {
  const pos = script.search(/^subprojects\s*\{/m);
  if (pos < 0) throw Error('Unsupported Android root Gradle template. Check the Flutter SDK version.');
  fs.writeFileSync(rootBuild, script.slice(0, pos) + hook + '\n\n' + script.slice(pos));
 }
 fs.writeFileSync(path.join(android, 'snugglee-agora.gradle'), `subprojects { p ->
    if (p.name == "agora_rtc_engine" || p.name == "iris_method_channel") {
        p.pluginManager.withPlugin("com.android.library") {
            p.extensions.getByName("androidComponents").finalizeDsl { dsl ->
                if ((dsl.compileSdk ?: 0) < 36) dsl.compileSdk = 36
            }
        }
    }
}
`);
}
const gradle=path.join(android,'app','build.gradle.kts');
let content=fs.readFileSync(gradle,'utf8');
if(!content.includes('// SNUGGLEE_SIGNING')){
 content='import java.util.Properties\nimport java.io.FileInputStream\n'+content;
 content=content.replace(/namespace = "[^"]+"/,'namespace = "com.snugglee.app"').replace(/applicationId = "[^"]+"/,'applicationId = "com.snugglee.app"');
 content=content.replace('android {',`// SNUGGLEE_SIGNING
val snuggleeKeys = Properties()
val snuggleeKeyFile = rootProject.file("key.properties")
if (snuggleeKeyFile.exists()) snuggleeKeys.load(FileInputStream(snuggleeKeyFile))
android {
    signingConfigs {
        create("snuggleeRelease") {
            keyAlias = snuggleeKeys.getProperty("keyAlias")
            keyPassword = snuggleeKeys.getProperty("keyPassword")
            storeFile = snuggleeKeys.getProperty("storeFile")?.let { file(it) }
            storePassword = snuggleeKeys.getProperty("storePassword")
        }
    }`);
 content=content.replace('signingConfig = signingConfigs.getByName("debug")','signingConfig = signingConfigs.getByName("snuggleeRelease")\n            isMinifyEnabled = true\n            isShrinkResources = true\n            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")');
 content=content.replace('buildTypes {','buildTypes {\n        debug { applicationIdSuffix = ".flutterdev" }');
 fs.writeFileSync(gradle,content);
}
// permission_handler_android needs compile API 37. Image picker requires
// min API 24. Leave the app target unchanged for this migration branch.
content=fs.readFileSync(gradle,'utf8')
 .replace(/compileSdk = [^\n]+/, 'compileSdk = 37')
 .replace(/minSdk = [^\n]+/, 'minSdk = 24');
fs.writeFileSync(gradle,content);
const manifest=path.join(android,'app/src/main/AndroidManifest.xml');
content=fs.readFileSync(manifest,'utf8');
if(!content.includes('android.permission.RECORD_AUDIO')){
 content=content.replace('<application',`<uses-permission android:name="android.permission.INTERNET"/>
    <uses-permission android:name="android.permission.RECORD_AUDIO"/>
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS"/>
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/>
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30"/>
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT"/>
    <application android:allowBackup="false" android:usesCleartextTraffic="false"`);
}
content=content.replace(/android:label="[^"]*"/,'android:label="Snugglee Live"');
content=content.replace('android:name=".MainActivity"','android:name="com.snugglee.app.MainActivity"');
fs.writeFileSync(manifest,content);
const kotlin=path.join(android,'app/src/main/kotlin/com/snugglee/app');
fs.mkdirSync(kotlin,{recursive:true});
fs.writeFileSync(path.join(kotlin,'MainActivity.kt'),`package com.snugglee.app
import android.provider.Settings
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
class MainActivity: FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "snugglee/device").setMethodCallHandler { call, result ->
            if (call.method == "androidId") result.success(Settings.Secure.getString(contentResolver, Settings.Secure.ANDROID_ID))
            else if (call.method == "giftRequest") {
                val key = call.argument<String>("key")
                val value = call.argument<String>("value")
                if (key == null || !key.startsWith("gift.")) result.error("invalid", "Invalid request", null)
                else {
                    val prefs = getSharedPreferences("snugglee_pending", MODE_PRIVATE)
                    if (value == null) result.success(prefs.getString(key, null))
                    else {
                        val editor = prefs.edit()
                        if (value.isEmpty()) editor.remove(key) else editor.putString(key, value)
                        if (editor.commit()) result.success(true) else result.error("storage", "Could not save request", null)
                    }
                }
            }
            else result.notImplemented()
        }
    }
}
`);
fs.writeFileSync(path.join(android,'app/proguard-rules.pro'),'-keep class io.agora.** { *; }\n');
const resources=path.join(android,'app/src/main/res/drawable');
fs.mkdirSync(resources,{recursive:true});
fs.copyFileSync(path.join(root,'assets/brand/app-icon.png'),path.join(resources,'snugglee_icon.png'));
content=fs.readFileSync(manifest,'utf8').replace('android:icon="@mipmap/ic_launcher"','android:icon="@drawable/snugglee_icon"');
fs.writeFileSync(manifest,content);
const debugManifest=path.join(android,'app/src/debug/AndroidManifest.xml');
fs.mkdirSync(path.dirname(debugManifest),{recursive:true});
let debug=fs.existsSync(debugManifest)?fs.readFileSync(debugManifest,'utf8'):'<manifest xmlns:android="http://schemas.android.com/apk/res/android"></manifest>';
if(!debug.includes('<application')) {
  debug=debug.replace('</manifest>','    <application xmlns:tools="http://schemas.android.com/tools" tools:replace="android:label" android:label="Snugglee Flutter" />\n</manifest>');
  fs.writeFileSync(debugManifest,debug);
}
console.log('Android configured. Release package com.snugglee.app; debug package com.snugglee.app.flutterdev. Existing release signing key required.');

const generatedTest=path.join(root,'test/widget_test.dart');
if(fs.existsSync(generatedTest)&&fs.readFileSync(generatedTest,'utf8').includes('Counter increments smoke test'))fs.unlinkSync(generatedTest);
