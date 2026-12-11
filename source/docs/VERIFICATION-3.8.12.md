# Verification — Snugglee 3.8.12

Checked 15 September 2026.

## Passed

- **60 targeted tests**, zero failures: host/admin/listener room rendering; separate host and eight guest seats; wallet navigation; host mic button dispatch; microphone restrictions and consent; stale voice-role callback recovery; room hierarchy and seat occupant races; admin grant/revoke permissions and notices; timed kick persistence up to 30 days; three-account device registration and returning users; fourth-account navigation blocking and stale result rejection; visible Google control, consent and legacy route; Google PKCE callback security/cancellation; room admission, hearts/gifts, entrance positioning/playback and Android release checks.
- **TypeScript**: `tsc --noEmit`.
- **Android production Hermes export** from the authoritative 3.8.12 source, using two Metro workers. Bundle includes Google sign-in, the three-account gate, host mic controls, 30-day timer and 3.8.12 marker; manual replay-entrance text is absent.
- **Production deployment**: `premium_room_and_device_accounts` migration applied successfully. Live `room_admin`, `room_seat_control` and `register_device_account` RPCs permit authenticated access and deny anonymous execution. Server policy records report 2026-09-15.1.
- **Live Google configuration**: public auth settings returned HTTP 200 with `external.google: true`.
- **Security advisor**: private tables intentionally have RLS with no client policies; access is through checked definer functions. The existing leaked-password-protection warning remains. No permissions were broadened to bypass checks.
- App/package/lock versions agree; original Snugglee launcher/adaptive icon bytes, package ID and Expo project ID are retained.

## Limits

- No signed APK was built or submitted here because this workspace has no authenticated Expo session. The Windows build helper uses the user's existing account, project and remote signing key.
- No physical Android/iOS microphone, Google browser-return or launcher-icon test was performed. The earlier Agora co-host setting was saved; a two-phone audio test remains necessary.
- A layout preview was attempted, but no browser executable was available and its download timed out. Component tests and production compilation passed; visual behavior on the device remains unverified.
- Three accounts are checked against the app-supplied OS-scoped device hash. This is not Play Integrity/App Attest hardware attestation. Resets, separate OS user profiles, different signing identities, iOS vendor-ID reset or modified/old clients can evade that identifier/gate.
- New device-processing wording was updated in the app and server policy records. The separately hosted website was not redeployed in this release.

The uploaded 3.8.10 APK was inspected without modification. It contained the Google sign-in string, but not the newer per-seat microphone controls; its presence alone did not establish that the user could reach that login screen. Both login routes now resolve to the current Google screen and the release/native build labels identify the installed version.
