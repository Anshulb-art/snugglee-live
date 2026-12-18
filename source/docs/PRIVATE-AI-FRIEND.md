# Private AI friend

Snugglee has an optional, adults-only AI conversation screen. It starts off each time. This branch needs a new native build. Expo Go, a JavaScript update on its own and the Android 7 build cannot run the feature.

## Using it

1. Open **Messages → AI friend**. When you are alone in a room, **More → Talk privately with an AI friend** offers to leave first. Cancel to stay in the room. No participant can be added to a private session.
2. Choose Mira or Arin and pick **Just listen**, **Think together** or **Light chat**. Turn the friend on. The app checks whether a local model is available. If Gemini Nano offers a download, the user chooses whether to proceed.
3. Pick a language and region. Preview an installed voice or keep text replies. **Read aloud** starts off and resets on friend or voice changes. Voice previews and replies can be heard by anyone nearby. Headphones are best.
4. Type to chat or tap the mic to send one spoken message. Stop cancels the current turn. The microphone never listens continuously. Switch off to clear. Switching friends clears messages and drafts.

## Privacy and safety boundaries

- A signed-in, age-confirmed, onboarded account with a matching profile is required behind the existing account and policy gates. No profile fields, contact details, account identifiers, room data, location or inbox text go into prompts. The default region comes from the device locale.
- A live or minimized room and game voice both block activation. Room occupancy only controls the menu invitation. Independent audio reservations prevent private chat while RTC startup or teardown is pending. A rejected release keeps the feature blocked. An explicit new session is required after audio conflicts.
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
node --test tests/private-friend-*.test.cjs tests/room-voice-audio-active.test.cjs tests/messages-inbox.test.cjs tests/live-room-screen-integration-native.test.cjs tests/voice-moderation.test.cjs tests/livekit-voice.test.cjs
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

## Platform references

- [Google on-device generative AI and device support](https://developers.google.com/ml-kit/genai/)
- [Gemini Nano direct access](https://developers.google.com/ml-kit/genai/prompt/android/get-started)
- [ML Kit data processing](https://developers.google.com/ml-kit/terms) and [additional generative AI terms](https://developers.google.com/ml-kit/genai-terms)
- [Android speech recognition](https://developer.android.com/reference/android/speech/SpeechRecognizer)
- [Apple on-device system model](https://developer.apple.com/documentation/foundationmodels/systemlanguagemodel) and [speech recognition](https://developer.apple.com/documentation/speech/sfspeechrecognitionrequest/requiresondevicerecognition)

