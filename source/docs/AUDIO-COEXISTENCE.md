# Audio coexistence

Game music and voice notes use Expo Audio's stable `keepAudioSessionActive: true` player option. On iOS, this prevents their pause and completion handlers from deactivating the shared audio session used by Agora. Local players still pause and release normally; they do not own global microphone permissions, routing, or session teardown. Music volume ducks independently when voice is enabled.

## iOS message-video limitation

With the installed Expo Video 57.0.4, simultaneous message-video playback and room/game voice is deliberately deferred. Its iOS VideoManager sets the shared session category to `playback` and mode to `moviePlayback`, including for muted/mixed playback. The installed SDK exposes no supported opt-out for that session management. Setting `audioMixingMode` alone does not preserve microphone capture.

Before constructing a native message-video player, Snugglee checks for an active persistent room or connecting/active match voice. The video area explains that room members must leave the live room, or match players must turn off game voice, to watch. It does not leave, end, mute, or alter membership automatically. After voice ends, the user presses **Play video** to start; playback never resumes automatically. A video already open on iOS is released when voice activates or the conversation loses focus.

Android retains its existing video behavior, including pausing on screen blur. Music and audio voice notes remain available alongside voice on both platforms.

This release does not replace native video dependencies or patch their source. A future simultaneous iOS video/voice implementation needs a player with explicit application-owned audio-session management and physical-device verification. React Native Video documents such an option, but it is not installed or enabled in this release.

## Evidence and validation

- Installed source: `node_modules/expo-audio/src/ExpoAudio.ts` and `ios/AudioModule.swift` (option-dependent player lifetime, pause/completion session handling).
- Installed source: `node_modules/expo-video/ios/VideoManager.swift` (session category and mode).
- [Expo Video audio mixing documentation](https://docs.expo.dev/versions/latest/sdk/video/#audiomixingmode).
- [React Native Video session-management option](https://docs.thewidlarzgroup.com/react-native-video/docs/v6/component/props/#disableaudiosessionmanagement).
- `tests/audio-session-coexistence.test.cjs` models the relevant installed iOS SDK behavior and failed for music/voice-note pause before the fix.
- `tests/message-video-voice.test.cjs` verifies native-player deferral, release on voice/blur, explicit replay, unchanged membership, and Android behavior.
- `tests/game-voice.test.cjs` checks that match audio reservation covers pending authorization through native teardown and clears on failure/background/off.

These tests do not substitute for hearing both ends on real iOS/Android devices. Device checks must include microphone transmission, speaker/headphone routing, music toggles, voice-note completion, and the iOS video deferral flow.
