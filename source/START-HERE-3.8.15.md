# Snugglee 3.8.15 — Play launch candidate

Your existing features, approved panda branding, Expo project and signing identity are retained. Google login remains enabled. Purchases stay Coming soon until store billing is ready.

1. Read docs/PLAY-LAUNCH-3.8.15.md for completed work and the remaining Play Console/device gates.
2. Build and test the standalone phone APK with BUILD-FRIENDS-APK.cmd.
3. Build the signed Google Play bundle with BUILD-PLAY-AAB.cmd, using production EAS public environment variables.
4. Upload to the appropriate Play test track, complete declarations and inspect the pre-launch report before production.

The reporting/consent migration is already deployed to the existing Snugglee backend. The legal/safety website update is published. Do not rerun historic backend installers blindly. This ZIP contains source and launch documents, not a signed APK/AAB.

20 September is a target, not confirmed approval. Developer verification, required closed testing, store review and actual-device acceptance remain external gates. See the exact status in docs/VERIFICATION-3.8.15.md.
