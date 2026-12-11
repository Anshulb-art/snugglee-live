const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
  withInfoPlist,
} = require("@expo/config-plugins");
const fs = require("node:fs/promises"),
  path = require("node:path");
module.exports = function withLiveRoomAudio(config) {
  config = withInfoPlist(config, (c) => {
    c.modResults.UIBackgroundModes = [
      ...new Set([...(c.modResults.UIBackgroundModes || []), "audio"]),
    ];
    return c;
  });
  config = withAndroidManifest(config, (c) => {
    const m = c.modResults.manifest;
    m["uses-permission"] = m["uses-permission"] || [];
    for (const name of [
      "FOREGROUND_SERVICE",
      "FOREGROUND_SERVICE_MEDIA_PLAYBACK",
      "FOREGROUND_SERVICE_MICROPHONE",
      "WAKE_LOCK",
    ])
      if (
        !m["uses-permission"].some(
          (x) => x.$["android:name"] === "android.permission." + name,
        )
      )
        m["uses-permission"].push({
          $: { "android:name": "android.permission." + name },
        });
    const app = m.application[0];
    app.service = app.service || [];
    if (
      !app.service.some(
        (s) => s.$["android:name"] === "com.snugglee.app.live.LiveRoomService",
      )
    )
      app.service.push({
        $: {
          "android:name": "com.snugglee.app.live.LiveRoomService",
          "android:exported": "false",
          "android:foregroundServiceType": "mediaPlayback|microphone",
          "android:stopWithTask": "true",
        },
      });
    return c;
  });
  config = withMainApplication(config, (c) => {
    const needle = "PackageList(this).packages.apply {";
    if (
      !c.modResults.contents.includes("com.snugglee.app.live.LiveRoomPackage()")
    ) {
      if (!c.modResults.contents.includes(needle))
        throw new Error(
          "Register LiveRoomPackage in the generated MainApplication",
        );
      c.modResults.contents = c.modResults.contents.replace(
        needle,
        needle + "\n              add(com.snugglee.app.live.LiveRoomPackage())",
      );
    }
    return c;
  });
  return withDangerousMod(config, [
    "android",
    async (c) => {
      const target = path.join(
        c.modRequest.platformProjectRoot,
        "app/src/main/java/com/snugglee/app/live",
      );
      await fs.mkdir(target, { recursive: true });
      for (const name of ["LiveRoomPackage.kt", "LiveRoomService.kt"])
        await fs.copyFile(
          path.join(__dirname, "native/live-room", name),
          path.join(target, name),
        );
      return c;
    },
  ]);
};
