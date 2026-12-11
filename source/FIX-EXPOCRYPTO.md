# Missing native components or Unable to load script

Start with READ-ME-FIRST.md. BUILD-ANDROID.cmd now creates a standalone release-mode APK, with JavaScript included. Install that APK and open Snugglee directly on the phone.

Missing ExpoCrypto, ExpoDevice, audio, notifications or billing modules means the installed native app lacks components required by the JavaScript. The source contains those dependencies; npm install or Metro reloads cannot update the installed APK. Build and install the current app using the existing project and signing key.

The Expo developer screen saying Unable to load script means the development client did not load the JavaScript. When intentionally using BUILD-DEVELOPMENT.cmd, keep Metro running and scan its current QR code on the same network. A port change from 8090 to 8091 changes the development URL. The standalone APK from BUILD-ANDROID.cmd does not use that connection.

An APK in an old Downloads folder may still be the earlier developer client. Install the APK from the latest preview build. If Android reports a signing/version/install error, retain that error before deleting anything.

The current build checks native generation and embedded JavaScript packaging. They do not prove that voice, billing, photos or room entrances work on a physical phone. Test these flows before public distribution.

References: [Expo development builds](https://docs.expo.dev/develop/development-builds/use-development-builds/), [standalone APK configuration](https://docs.expo.dev/build-reference/apk/).
