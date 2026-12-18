const { withGradleProperties } = require('@expo/config-plugins');
// Explicit release floor; never lower a newer configured SDK.
module.exports = config => withGradleProperties(config, result => {
  for (const key of ['android.compileSdkVersion', 'android.targetSdkVersion']) {
    const existing = result.modResults.find(item => item.key === key);
    const value = String(Math.max(36, Number(existing?.value) || 36));
    result.modResults = result.modResults.filter(item => item.key !== key);
    result.modResults.push({ type: 'property', key, value });
  }
  // The full build includes ML Kit. The Android 7 build omits its dependency
  // and compiles only the unavailable shim in modules/private-friend.
  if (process.env.SNUGGLEE_LEGACY_ANDROID !== '1') {
    const key = 'android.minSdkVersion';
    const current = result.modResults.find(item => item.key === key);
    const value = String(Math.max(26, Number(current?.value) || 0));
    result.modResults = result.modResults.filter(item => item.key !== key);
    result.modResults.push({ type: 'property', key, value });
  }
  return result;
});
