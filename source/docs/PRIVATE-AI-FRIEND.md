# Private AI friend

Snugglee has an optional, adults-only AI conversation screen. It starts off each time. This branch needs a new native build. Expo Go, a JavaScript update on its own and the Android 7 build cannot run the feature.

## Using it

1. Open **Messages → AI friend**. When you are alone in a live room, tap **AI friend · Private** under the seats or **More → AI friend · Mira & Arin**. Continue to stay in the room while shared audio disconnects. Turning the AI off, pressing Back or detecting a second participant ends the panel and reconnects room audio muted.
2. Choose Mira or Arin. **Add as friend** saves a shortcut under **Messages → Friends** and **Friends**. Remove it from either list or the AI screen. Opening a shortcut never turns on the microphone or model. Pick **Just listen**, **Think together** or **Light chat**. Turn the friend on. The app checks whether a local model is available. If Gemini Nano offers a download, the user chooses whether to proceed.
3. Open **Set up voice** or the language button, then pick a language and region. Preview an installed voice or keep text replies. **Read aloud** starts off and resets on friend or voice changes. Voice previews and replies can be heard by anyone nearby. Headphones are best. On Android, install the desired offline voice packs in the system speech engine first. Select a voice, tap **Apply**, then turn on **Read aloud**. Try a short typed greeting before trying the microphone. The phone needs a separate local speech recognition pack for the exact region.
4. Type to chat or tap the mic to send one spoken message. Stop cancels the current turn. The microphone never listens continuously. Switch off to clear. Switching friends clears messages and drafts.

## Privacy and safety boundaries

- A signed-in, age-confirmed, onboarded account with a matching profile is required behind the existing account and policy gates. No profile fields, contact details, account identifiers, room data, location or inbox text go into prompts. The default region comes from the device locale.
- The standalone AI screen remains blocked by live and minimized rooms. The room panel requires a current single-member visit, a live membership subscription and a fresh snapshot. Music must be idle. Game voice blocks both paths. The room provider invalidates outstanding unmute operations, shuts down the shared audio engine and keeps the visit alive. Private audio waits for engine teardown. A failed release keeps it blocked.
- During a private room session, a realtime change triggers a fresh snapshot. A five-second fallback checks for stale or failed reads. A join can take time to detect, but the AI and its audio never publish into the shared stream. Confirmed membership changes, loss of subscription, activity changes or an expired visit end private mode. The shared composer stays separate and is hidden until room audio returns. Returning never opens the mic.
- Opting into contacts stores the chosen Mira and Arin identifiers in a device-local list keyed by account. Removing both deletes that entry. This list contains no voice preferences, messages, transcripts or recordings. Human profiles, relationships and online presence are unaffected.
- Chat is held in React memory. At most six exchanges appear, and the model receives the current message plus up to four completed turns within a 1,200-character history budget. Messages are limited to 480 characters. A fresh native request is made per answer. The conversation has no restore path, file, analytics event, server endpoint, database, push notification, sync, backup or cloud fallback in Snugglee.
- Switching off, switching accounts, leaving the view, backgrounding, starting room or game audio, and ten minutes of inactivity discard the conversation. Operation IDs reject late callbacks. Screen-capture prevention and app-switcher protection are requested through the same shared guard as private photos. If protection fails, the chat cannot start.
- Clearing references does not securely overwrite memory in the OS or JavaScript runtime. Model downloads and language packs use device storage. Google receives ML Kit usage and performance metrics. Model inputs and outputs are processed locally. OS diagnostics, keyboards, accessibility services, screenshots taken outside app control, device audio providers and normal account or room activity have independent privacy boundaries. Do not promise zero device data. Verify store privacy disclosures and support materials before release.
- The friend identifies as AI. Its instructions encourage ordinary human contact, avoid exclusivity, discourage professional advice and point toward real-world help if danger is imminent. AI output can be inaccurate. Built-in safety checks and instructions do not guarantee safe answers. There is no live crisis monitoring or emergency calling. Do not use this feature for diagnosis or treatment.

## Supported environments

| Component | Availability |
| --- | --- |
| Android inference | Google ML Kit direct model access 1.0.0 and Gemini Nano on compatible AICore devices. No hosted inference fee. The full build targets Android 8 or later. This minimum is a build requirement, and many newer phones still lack a compatible model. |
| iOS inference | Build with Xcode 26 and Swift compiler 6.2 or newer. iOS 26 or newer, Apple Intelligence enabled, compatible hardware, supported locale and downloaded model required. The built-in on-device Foundation Models system model has no per-message fee. |
| Dictation | Android requires the dedicated on-device recognizer on API 31 or later. API 33 and above also check the installed language. iOS verifies locale and on-device support, then requires local recognition. No speech recording files. |
| Voices | Only exact regional matches are used. iOS filters installed Apple system voice identifiers and gender metadata. Apple provides no per-voice offline attestation. Android accepts installed, non-network system voices and blocks TTS if a third-party engine could be used. Android reports no reliable gender information. Audition and choose unlabeled voices manually. |
| Language coverage | The picker includes common regional choices plus the phone locale and installed voices. Language availability, generation quality, speech recognition and synthesis differ by device. Unsupported model languages can fail even when speech is present. If speech fails, try typing. If the local model is unavailable the feature stays unavailable. |

## Building and validation

Use the existing project credentials and release profiles. No AI API key or Supabase migration is needed. Native source is in `modules/private-friend` and is autolinked by Expo. The full Android build uses `android.minSdkVersion=26`. For a separate Android 7-compatible build set `SNUGGLEE_LEGACY_ANDROID=1` before a clean prebuild using the original API 24 minimum. That build compiles a small unavailable module without ML Kit. Keep separate builds on their own runtime fingerprints.

Run these from `source/` in a clean checkout with installed dependencies. Generate platform projects only in a clean working copy.

```sh
npx tsc --noEmit
node --test tests/private-friend-*.test.cjs tests/room-voice-audio-active.test.cjs tests/messages-inbox.test.cjs tests/profile-visitors-native.test.cjs tests/live-room-refresh.test.cjs tests/live-room-screen-integration-native.test.cjs tests/voice-moderation.test.cjs tests/livekit-voice.test.cjs
npx expo-modules-autolinking resolve --platform android
npx expo-modules-autolinking resolve --platform apple
EAS_BUILD_PROFILE=production npx expo prebuild --no-install
npx expo export --platform android --platform ios
```

Tests use simulated native responses and source checks. Prebuild and bundle export do not compile Swift or Kotlin. Before rollout, build signed binaries and check the following on physical devices.

- Run a supported iPhone and Android phone in airplane mode after model and voice setup. Verify both personas, regional variants, denied mic or speech permissions, unavailable voices, and voice packs removed after selection. Try an unsupported phone and the Android 7 build.
- Confirm that genuine first-run permission sheets do not start a later stale recording. Interrupt capture, generation, speech and sample playback with Stop, a call, headphone removal, lock, background, sign-out and rapid reopening. Verify the microphone indicator, speaker silence and app switcher.
- Exercise solo-room cancellation and exit, minimized rooms, slow Agora and LiveKit disconnects, game voice, and a room deep link mid-reply. Verify no private playback reaches another participant.
- Inspect device storage, service requests and logs with synthetic test phrases. Verify a fresh launch has no conversation and no transcript reaches analytics or the network. Test actual model responses in the launch languages with human reviewers, including distress, sensitive topics, refusal behavior and attempted dependency.

## Internal Android APK

The existing Expo project is `snugglee/snugglee` and the build root is `source/`. Use Android and the existing `friends` profile, keeping its signing credentials and configured development environment. The profile builds the standalone ARM APK. The production profile makes an app bundle. An APK from another commit cannot verify this feature.

On an authenticated workstation the existing `BUILD-ANDROID.cmd` does the submission and verification. On a Unix host with a clean checkout, use the following commands in `source/`.

```sh
npm ci
export EAS_NO_VCS=1 EAS_PROJECT_ROOT="$PWD"
npx --yes eas-cli@24.4.0 whoami
npx --yes eas-cli@24.4.0 build --platform android --profile friends --wait --non-interactive --json > friends-build.json
node scripts/download-friends-apk.cjs friends-build.json
```

Keep the build JSON and signing material out of Git. The branch workflow checks native compilation and can submit a marked internal APK commit when Actions is enabled, the repository owner triggers it and an Expo credential is available. The private download stays in Expo. A branch push, successful JavaScript export or completed prebuild alone does not mean an APK exists.

## Platform references

- [Google on-device generative AI and device support](https://developers.google.com/ml-kit/genai/)
- [Gemini Nano direct access](https://developers.google.com/ml-kit/genai/prompt/android/get-started)
- [ML Kit data processing](https://developers.google.com/ml-kit/terms) and [additional generative AI terms](https://developers.google.com/ml-kit/genai-terms)
- [Android speech recognition](https://developer.android.com/reference/android/speech/SpeechRecognizer)
- [Apple on-device system model](https://developer.apple.com/documentation/foundationmodels/systemlanguagemodel) and [speech recognition](https://developer.apple.com/documentation/speech/sfspeechrecognitionrequest/requiresondevicerecognition)

