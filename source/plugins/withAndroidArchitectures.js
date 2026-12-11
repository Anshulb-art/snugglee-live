const {withGradleProperties} = require('@expo/config-plugins');

// Scope the directly installed test APK to the selected CPUs. Store bundles
// keep the default architecture set, and Google Play delivers the device's split.
module.exports = function withAndroidArchitectures(config) {
  const requested = process.env.SNUGGLEE_ANDROID_ARCHITECTURES;
  if (!requested) return config;
  const architectures = [...new Set(requested.split(',').map(value=>value.trim()))];
  const supported = new Set(['armeabi-v7a','arm64-v8a','x86','x86_64']);
  if (!architectures.length || architectures.some(value=>!supported.has(value))) {
    throw new Error('SNUGGLEE_ANDROID_ARCHITECTURES contains an unsupported Android CPU architecture.');
  }
  return withGradleProperties(config, result=>{
    result.modResults = result.modResults.filter(item=>item.key!=='reactNativeArchitectures');
    result.modResults.push({type:'property',key:'reactNativeArchitectures',value:architectures.join(',')});
    return result;
  });
};
