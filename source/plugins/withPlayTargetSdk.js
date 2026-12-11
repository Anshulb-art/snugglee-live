const { withGradleProperties } = require('@expo/config-plugins');
// Explicit release floor; never lower a newer configured SDK.
module.exports = config => withGradleProperties(config, result => {
  for (const key of ['android.compileSdkVersion', 'android.targetSdkVersion']) {
    const existing = result.modResults.find(item => item.key === key);
    const value = String(Math.max(36, Number(existing?.value) || 36));
    result.modResults = result.modResults.filter(item => item.key !== key);
    result.modResults.push({ type: 'property', key, value });
  }
  return result;
});
