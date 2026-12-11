# Snugglee 3.8.3 validation — 14 September 2026

These checks ran against the source package in a Linux workspace. No Android APK/AAB was compiled here, no EAS build was submitted here and no physical-device test was performed.

| Check | Observed result |
| --- | --- |
| TypeScript | npm run typecheck passed. |
| Automated tests | 67 passed, 0 failed, 0 skipped. Includes startup recovery, room-entry lifecycle, account-support consent and new Android packaging checks. |
| Android native generation | Clean Expo prebuild completed. Generated versionName was 3.8.3, bundleCommand was export:embed, launchMode was singleTop and the Agora audio-only exclusion marker was present. |
| Preview architecture | Generated reactNativeArchitectures was arm64-v8a. Plugin checks also covered universal configuration, unchanged production defaults and rejected invalid values. |
| Android JavaScript export | Completed with Hermes bundle AppEntry-d4f80156625ed29ff288722e8c0c59c9.hbc, approximately 7.7 MB. |
| iOS JavaScript export | Completed with Hermes bundle AppEntry-95e8f099238d8b2462d38a615f7b8651.hbc, approximately 7.7 MB. This is not an iOS native build. |
| EAS archive root | Tested the official eas-cli 24.4.0 NoVcsClient implementation with Windows path semantics and the absolute project-root setting. It returned that root without calling parent Git discovery. |
| Cloud upload exclusions | Tests confirmed .easignore omits generated, local environment and unrelated files while retaining app code, assets, plugins and required lifecycle scripts. |
| Build artifact checker | Synthetic ZIP directory fixtures covered missing embedded JavaScript, mismatched CPU libraries, truncated archives and size reporting. Real APK validation remains pending. |
| Active artwork | All 16 active entrance atlas PNGs remain byte-identical to the delivered 3.8.2 archive. No resolution, frame count or timing reduction. |
| Source cleanup | Removed 18 unused legacy PNGs totaling 9,423,437 bytes. They were already absent from runtime exports, so this is a source/archive saving. |

## Remaining validation

Cloud lifecycle hooks are configured to verify native generation and inspect the finished APK/AAB. Those hooks have only been exercised locally with generated files and test fixtures; a successful cloud native build and its artifact report are still required.

Complete docs/DEVICE-ACCEPTANCE.md on phones. In particular, confirm launch without Metro, profile and cover persistence after restart, visible four-second entrances in both own and other rooms, voice, paid entitlements and account isolation. Backend deployment and provider configuration remain separate gates described in docs/RELEASE-3.8.2.md.

Actual APK size, installed size, cold-start time and real-device rendering are unmeasured. Current visual design and custom animation quality are not represented as finished by these code checks. This package is an acceptance candidate, not a verified public release.
