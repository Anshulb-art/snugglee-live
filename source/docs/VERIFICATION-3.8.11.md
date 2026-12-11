# Verification — Snugglee 3.8.11

Checked 15 September 2026.

## Passed

- 45 targeted tests: database moderation, durable mute and lock behavior, role hierarchy, changed-seat occupants, self-unmute restrictions, mic acceptance into unlocked seats, component actions and request deduplication, complete host/admin/listener room renders, wallet navigation, Google sign-in flow, voice demotion/recovery, automatic entrances, member actions, and Android release safeguards.
- `tsc --noEmit`.
- Android production Hermes export from the 3.8.11 project root. Checked the emitted bundle for the new mic controls, wallet coins, Google login and version marker; the replay-entrance text is absent.
- All 22 original asset files match the delivered 3.8.10 archive byte for byte, including the panda launcher and adaptive icons.
- Package/app/lockfile versions agree; Expo project and Android package identifiers are unchanged.
- Production migration succeeded. The new RPC exists, authenticated callers can reach it, and anonymous callers cannot execute it.
- Supabase security advisor returned no new mic-control warning. Existing private-table policy notices and the existing disabled leaked-password-protection warning remain.
- Supabase reports ACTIVE_HEALTHY, 14 ACTIVE functions and successful latest runs of the three scheduled database jobs.

## Limits and launch blocker

The deployed Agora token endpoint returned HTTP 503: `Voice security configuration is required`. Live audio remains blocked until Agora co-host authentication is enabled and the matching server flag is set. This setting was not bypassed.

No authenticated Expo session was available here, so no signed 3.8.11 APK was produced or submitted. No emulator or physical Android/iOS device test was performed. Google login and live audio still require end-to-end device verification. The uploaded signed 3.8.10 APK was not modified.
