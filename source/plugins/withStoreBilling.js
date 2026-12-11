const {
  withAndroidManifest,
  withFinalizedMod,
  AndroidConfig,
} = require("@expo/config-plugins");
const path = require("node:path");
module.exports = function withStoreBilling(config) {
  config = withAndroidManifest(config, (result) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(
      result.modResults,
    );
    // Expo's URI-scheme plugins locate singleTask activities during generation.
    activity.$["android:launchMode"] = "singleTask";
    return result;
  });
  return withFinalizedMod(config, [
    "android",
    async (result) => {
      const file = path.join(
        result.modRequest.platformProjectRoot,
        "app/src/main/AndroidManifest.xml",
      );
      const manifest =
        await AndroidConfig.Manifest.readAndroidManifestAsync(file);
      // Set billing-compatible launch mode after Expo has installed its URI schemes.
      AndroidConfig.Manifest.getMainActivityOrThrow(manifest).$[
        "android:launchMode"
      ] = "singleTop";
      await AndroidConfig.Manifest.writeAndroidManifestAsync(file, manifest);
      return result;
    },
  ]);
};
