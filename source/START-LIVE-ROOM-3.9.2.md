# Snugglee 3.9.2 — live room rebuild and room links

This source release replaces the room screen and its session ownership. It does not update installed phones, deploy a database, publish a website or contain a signed APK. Build a new native app: an OTA update cannot install the Android background-audio module.

## What changed

- The active room lives above navigation. Opening profiles, messages or another screen keeps the same membership and RTC engine. A compact room bar returns to it; Leave explicitly disconnects, while End is separately confirmed and host-only.
- The new charcoal room has a compact header, host identity, follow/share/audience controls, a host stage, small mic seats, `+` empty seats, actual-volume speaking rings, compact chat, and dark action sheets. No Cuddle, Viya, WePlay or Plato graphics or source were copied.
- Microphone requests, consent invitations, invitation expiry, seat reservations, movement, locks, self-mute and moderator mute are backed by checked database functions. An invitation never switches someone's microphone on. Approved members start muted.
- A single quick-profile sheet is used by seats, audience, chat names, join events and gift-sender actions. It connects to real follow/friend/message/gift/profile operations and shows compact levels, equipped identity, VIP/aristocracy and visible gender. The current source has no family/CP backend; those are not fabricated in this release.
- Owner and Super Admin accounts reject moderation, including from another protected account. An Official badge alone gives no moderation authority. Host/admin controls follow the backend hierarchy; permanent room block remains host-only in the room UI. The separate platform center supports scoped room/global restrictions, expiry, revocation, account suspension, history and internal notes.
- Room admins persist independently of online membership. The host can remove an offline admin. Administrative changes propagate without rejoining.
- Hearts use a bounded native animation pool and a separate server count, never chat messages. Ordinary room events are short-lived and distinct from human chat; equipped entrances use the existing effect renderer without resizing the room.
- Chat supports compact identity labels, wrapping, mentions, replies, translation and reporting. The composer remains above the Android keyboard; the seat stage collapses while typing. Translation uses the existing configured translation service.
- Room settings, cover, background, description, announcement, language, category, access controls and feature switches use real updates. The room music controls broadcast through Agora and persist playback status. Existing games and gifts remain connected to their established backend flows.
- Public-room participants can all share the room they are viewing. Copy Link, native Share, Invite Friends, Send in Snugglee, Copy Room ID and QR all use the room's permanent public ID. Private-room sharing remains restricted to the host/protected platform staff.
- Invitations are rate limited and deduplicated, create real notifications/DM room links, and track opened/joined/expired states. Host/platform sharing analytics use recorded actions and confirmed joins.
- Logged-out links retain their room destination through authentication. All entry paths still run normal access, suspension, room-ban, password/invite, capacity and configured age/region checks. The web handler includes public-only previews, offline/unavailable states and platform association endpoints.

## Implementation map

| Area | Source |
| --- | --- |
| Session and RTC lifetime | `src/room/LiveRoomProvider.tsx`, `src/hooks/useRoomSession.ts`, `src/hooks/useAgoraVoice.ts` |
| Room, seats, chat and sheets | `src/room/` |
| Platform moderation | `src/screens/ModerationCenterScreen.tsx` |
| Scoped authority and restrictions | `supabase/migrations/20260918201612_live_room_control_system.sql` |
| Sharing/invitations/analytics | `supabase/migrations/20260918200411_room_share_links.sql`, `src/components/RoomShareSheet.tsx` |
| Authentication/link continuation | `src/components/RoomDeepLinks.tsx`, `src/screens/SharedRoomScreen.tsx`, `src/services/roomLinks.js` |
| Public landing pages and associations | `web/room-links/` |
| Enforcing existing RTC tokens | `supabase/functions/apply-room-moderation/`, `supabase/functions/_shared/room-audio-enforcement.ts` |
| Android foreground audio | `plugins/withLiveRoomAudio.js`, `plugins/native/live-room/` |

Existing rooms, members, seats, messages, requests, gifts, room bans, invitations and audit tables are reused. The private scoped-restriction ledger adds global/combined scopes, revocation and internal notes that the older per-room mute/ban tables did not represent. Old moderation entry points retain the stronger protected-account checks. Historical room blocks remain available in the existing block-list controls.

The old `src/screens/RoomScreen.tsx` remains in the archive for compatibility/reference, but the active navigator routes to `src/room/LiveRoomScreen.tsx`. It does not mount a second room/voice session.

## Install in this order

1. Back up the intended database and verify migration history. Apply all missing migrations in timestamp order, including the room-sharing and live-control migrations. Do not paste the historical bootstrap over an existing production database.
2. Configure Agora co-host authentication and backend secrets. Add `AGORA_CUSTOMER_ID`, `AGORA_CUSTOMER_SECRET` and a random `ROOM_AUDIO_WORKER_SECRET` of at least 32 characters alongside the existing Agora App ID/certificate. Set `AGORA_COHOST_AUTH_ENABLED=true` only after the project feature is enabled. These values are server-only.
3. Deploy `apply-room-moderation` and the updated `agora-token`. The token function fails closed if RTC enforcement is not configured or pending permission work has not completed. Existing tokens have a 60-second lifetime; durable provider jobs revoke existing join/publish privileges sooner. This is not a promise of zero latency during provider/network failure.
4. Add Vault entries `room_audio_project_url` (the project's HTTPS Supabase URL) and `room_audio_worker_secret` (matching the Edge secret). Apply `ops/install-room-audio-worker.sql`. It schedules pending work every five seconds; expired restrictions are evaluated server-side, including when clients are offline. Review cron results and pending jobs during staging. Jobs use leases, generation checks, bounded parallelism, checkpoints and retry; keep the worker enabled in production.
5. Deploy `web/room-links/worker.mjs` on the actual Snugglee domain, or adapt its standard Request/Response handler into the existing website. `wrangler.jsonc` is supplied for Cloudflare; it is not evidence that the current domain uses Cloudflare. See the web README for exact configuration. Preserve the rest of the website routes.
6. Build and sign new Android/iOS binaries with the existing public app environment. Android contains the registered foreground service, notification, microphone permissions and verified-link intent filters. iOS declares audio background mode and associated domains. Configure both domain association files using actual signing/team identifiers. Never use guessed certificate fingerprints.
7. Complete the device checklist below on staging before production rollout. Release the app only after backend and web routes work. The source ZIP is not an APK and cannot be installed on a phone.

## Verification completed here

- App/backend regression suite: **237 passed, 0 failed, 0 skipped**. This includes the existing gaming tests and new room sharing, authorization, lifecycle, database-upgrade, moderation/expiry, RTC lease, offline-admin and privacy tests.
- TypeScript application checks passed.
- Deno checks passed for the changed Edge functions. Three RTC-worker tests passed, including provider failure and an already-leased pending operation.
- Android Hermes/assets export passed; generated Android native project includes the registered module and foreground service. Native Kotlin compilation, signing and installation were not performed.
- The actual new React Native room components were rendered through React Native Web at **320, 390 and 768 pixels**. Sharing, closing the sheet, minimizing, returning, page errors and horizontal overflow were checked. No page errors or overflow occurred.
- `docs/previews/live-room-390.png` and `live-room-share-390.png` are fixture-based visual evidence. Account/voice/backend boundaries were mocked; the screenshots are not production sessions. Direct Playwright/Chromium was used because the agent-browser executable could not run in this environment.

The database tests restore the production-schema fixture and apply upgrades, including the full post-baseline migration chain. They exercise multiple identities, but are not a simultaneous four-device network/audio test. No production database or live provider account was changed.

## Required device acceptance — not yet run

Use four real authenticated clients: Host, assigned Admin, Mic User and Audience. Add protected platform accounts for authority checks.

1. Join through a public link before/after login. Confirm the exact host room, one lightweight join event, and no ownership change. Repeat with private/password/invite-only, full, kicked, room-blocked, globally suspended, offline and deleted rooms. Scan the QR on a second phone.
2. Invite/decline/accept/expire mic invitations; request/cancel/approve/decline; race two users for the same seat. Confirm no involuntary capture, no duplicate assignment, and self-unmute for host/admin/normal users.
3. Mute/kick/restrict each scope, attempt bypass with old/direct API calls, let restrictions expire, revoke from the platform center, and confirm all clients update. Verify no account can moderate Owner/Super Admin; Officials remain eligible ordinary targets. Inspect audit history.
4. Navigate Home/Profile/Messages/Store, use Android Back, then return through the mini-player. Test screen lock, app background, notification permission denial, microphone denial, Bluetooth route changes, audio interruptions and OS process termination on supported Android/iOS versions. Explicit Leave and host-only End must remain distinct.
5. Interrupt/recover the network; check the 90-second membership grace, visible reconnection, seat/mute recovery and honest disconnected state when the OS stops the session. A force-stopped application is not claimed to remain connected.
6. Confirm rapid reactions, concurrent chat, actual voice-level rings, entrance/gift effects and several speakers on low-end devices. Profile touch targets and the composer must remain usable with large text and the keyboard open. Check reduced motion and screen-reader labels.
7. Exercise music pause/resume/stop and voice/game coexistence, link notifications, duplicate invite prevention, recipient status, sharing analytics and native external share apps. Run representative audience/load tests; no large-audience performance certification is claimed here.

Production release is blocked on those device/provider/domain checks, not on decorative placeholder controls. Family/CP identity support, guaranteed deferred routing across a fresh app-store install and integration of every Plato title are not supplied by this room release. The existing game catalogue and its previously documented limits remain unchanged.

## References

- [Agora channel-management rules](https://docs.agora.io/en/api-reference/api-ref/rtc/create-ban-rule)
- [Android foreground-service types](https://developer.android.com/develop/background-work/services/fgs/service-types)
- [Supabase scheduled Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions)

The complete supplied room specification is preserved in `docs/specs/live-room-user-requirements.md`.
