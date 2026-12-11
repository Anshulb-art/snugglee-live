const { withFinalizedMod, IOSConfig } = require('@expo/config-plugins');
const fs = require('node:fs/promises');
const plist = require('@expo/plist').default;

// The installed release uses embedded JavaScript. It must not ask users to
// discover Expo development servers on their local network.
module.exports = function withIOSRelease(config) {
  return withFinalizedMod(config, ['ios', async result => {
    // Expo's built-in mods run after ordinary custom Info.plist mods. Apply the
    // release-only cleanup to the final generated plist so later mods cannot
    // restore development discovery prompts.
    const file = IOSConfig.Paths.getInfoPlistPath(result.modRequest.projectRoot);
    const info = plist.parse(await fs.readFile(file, 'utf8'));
    if (['ios-simulator', 'ios-friends', 'ios-testflight', 'production'].includes(process.env.EAS_BUILD_PROFILE)) {
      delete info.NSLocalNetworkUsageDescription;
      delete info.NSBonjourServices;
      delete info.RCTMetroPort;
      if (info.NSAppTransportSecurity) delete info.NSAppTransportSecurity.NSAllowsLocalNetworking;
    }
    if (config.userInterfaceStyle === 'dark') info.UIUserInterfaceStyle = 'Dark';
    await fs.writeFile(file, plist.build(info));
    return result;
  }]);
};
