const {withGradleProperties,withAndroidManifest,withDangerousMod}=require('@expo/config-plugins');
const fs=require('node:fs'),path=require('node:path');
module.exports=function withReleaseHardening(config){
 config=withGradleProperties(config,c=>{const values={'android.enableMinifyInReleaseBuilds':'true','android.enableShrinkResourcesInReleaseBuilds':'true','expo.useLegacyPackaging':'true'};c.modResults=c.modResults.filter(x=>!Object.hasOwn(values,x.key));for(const [key,value]of Object.entries(values))c.modResults.push({type:'property',key,value});return c;});
 config=withAndroidManifest(config,c=>{const app=c.modResults.manifest.application?.[0];if(app){app.$['android:allowBackup']='false';app.$['android:usesCleartextTraffic']='false';}return c;});
 return withDangerousMod(config,['android',async c=>{
  const file=path.join(c.modRequest.platformProjectRoot,'app/proguard-rules.pro');
  let current=fs.existsSync(file)?fs.readFileSync(file,'utf8'):'';
  const blocks=[
   ['# Snugglee native voice reflection','-keep class io.agora.** { *; }'],
   // WebRTC 150.7871.01 omits this generated bridge. Its only reference is the
   // unused late ClassLoader-replacement API; normal JNI init supplies the loader
   // directly. Do not suppress other JNI/WebRTC classes or disable release R8.
   // Chromium source: third_party/jni_zero/java/src/org/jni_zero/JniZero.java
   ['# Snugglee: WebRTC M150 unused late ClassLoader bridge','-dontwarn livekit.org.jni_zero.JniZeroJni'],
  ];
  for(const [marker,rule] of blocks){
   if(!current.split(/\r?\n/).some(line=>line.trim()===rule))current+='\n'+marker+'\n'+rule+'\n';
  }
  fs.writeFileSync(file,current);
  return c;
 }]);
};
