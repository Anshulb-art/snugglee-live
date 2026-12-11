# Snugglee 3.8.11 — room microphone controls

This is the complete updated app source, not a signed APK. Install a newly built APK to see these screen changes; version 3.8.10 will not update automatically.

## What changed

- Hosts and room admins can open **Manage mics** above the stage. Tapping an occupied seat also exposes its mic controls on the member profile.
- Mute, unmute, lock and unlock are checked by the server. Hosts can manage room admins and normal speakers; room admins can manage normal speakers, but cannot control the host or peer admins. Platform account permissions still apply.
- Empty seats are tappable. Admins can lock/unlock them; listeners can request an available seat. Locking an occupied mic stops publishing. Unlocking or releasing a mute lets the speaker unmute their own microphone.
- Hosts retain their own mute/unmute button. Their host seat cannot be locked. Bulk locking touches only empty seats.
- Fixed a bug that put listeners with no assigned seat into the stage display.
- Removed the manual replay-entrance button. Equipped entrance effects still play automatically when people arrive.
- Added **Your coins** beside room hearts, showing the signed-in user's wallet balance. Tap it to open the wallet. Hearts remain free.
- Retained the Snugglee panda app/adaptive icons, Google login, membership features, existing Expo project and Android signing identity.

## Build the APK

1. Extract this ZIP into a new folder on your Windows computer.
2. Double-click **BUILD-FRIENDS-APK.cmd**. The banner must say **Snugglee 3.8.11**.
3. Reuse your existing **snugglee** Expo account, project and remote signing key. EAS increments the build number automatically.
4. After the build finishes, install **FRIENDS-APK/Snugglee-3.8.11-...apk** over the current app. Do not uninstall unless you intend to clear local app data.
5. If only the download fails, run **DOWNLOAD-FRIENDS-APK.cmd** to download the same build.

The app runs without Expo Go or a local Metro server. EAS queue time is controlled by Expo. No new EAS build was submitted from this workspace because it does not have your authenticated Expo session.

## Server status checked on 15 September 2026

- Supabase project `fzpokiuqrnqqlrgryfat`: **ACTIVE_HEALTHY**.
- All 14 Edge Functions: **ACTIVE**.
- Presence cleanup, support expiry and event reminder jobs: latest runs **succeeded**.
- The new individual mic-control database update is already deployed. Anonymous access to this RPC is denied.
- At the check, there were no active rooms or room members.
- **Live voice is blocked:** a direct request to the deployed Agora token endpoint returned HTTP 503 with `Voice security configuration is required`. An active server does not mean live audio is configured.

## Finish the voice setup

1. Open the existing project in [Agora Console](https://console.agora.io/). Under Projects, edit it and enable **co-host authentication** in Features. If the feature is unavailable, ask Agora support to enable it. See [Agora's instructions](https://docs.agora.io/en/realtime-media/im/build/secure-access-and-authentication/access-token-2#enable-co-host-authentication).
2. Only after that feature is enabled, go to this Supabase project's **Edge Functions → Secrets** and set `AGORA_COHOST_AUTH_ENABLED` to `true`. Keep the existing `AGORA_APP_ID` and `AGORA_APP_CERTIFICATE`.
3. Open the updated app on two phones. Sign in, enter the same room, allow microphone access, and verify both directions of speech, mute/unmute and locked seats. Do not set the flag without enabling the Agora feature: subscriber tokens otherwise may not enforce publish restrictions.

Google browser login and live audio still need device verification. These checks do not promise uninterrupted 24/7 service. Billing and payouts remain disabled.

For website/domain and Google configuration, see the existing **START-HERE-3.8.10.md** deployment instructions. That document records the earlier release; build this 3.8.11 folder for the current changes.
