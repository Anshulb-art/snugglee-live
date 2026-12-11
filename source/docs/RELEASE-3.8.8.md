# Snugglee 3.8.8 — live-room moderation

This source release adds profile actions and enforces the same permissions at the database and voice-token boundaries. It retains the Sovereign collection and existing economy. It has not been deployed to the live server or built into a signed APK in this task.

## Profile actions

Tap a room member, then the three dots next to their profile details. Actions have readable descriptions, 48-point touch targets, confirmation, duplicate-tap protection, and server errors that leave the action review available. Menus scroll on small screens.

| Actor | Regular member | Room admin (cohost/moderator) | Room host |
|---|---|---|---|
| Host / room creator | Mute, release mute, timed mute, kick, timed kick, timed or indefinite room block | Same controls | Cannot moderate self |
| Room admin | Mute, release mute, timed mute, kick, timed kick | Cannot moderate peers | Cannot moderate host |
| Regular member | Personal block/unblock and report | Personal block/unblock and report | Personal block/unblock and report |

Existing platform staff have a separate hierarchy: owner > super admin > platform admin > platform moderator > room host > room admin > regular member. A room host cannot override protected platform staff. Paid membership never grants moderation authority. All room moderation requires fresh active membership; the server checks current roles again when the action is confirmed.

Timers: **5 minutes, 15 minutes, 1 hour, 24 hours, 7 days**. The server accepts whole-minute durations from 1 through 10,080 and rejects invalid or nonpositive durations.

- **Mute microphone:** restricts microphone access until an authorized moderator releases it. A timed mute expires by server time. Restrictions survive leaving and rejoining. The member remains in the room.
- **Release mute:** restores permission to speak, while keeping the microphone off until the member chooses to unmute. It does not undo a separate room-wide or seat mute.
- **Kick now:** removes the current room visit; a new join is allowed.
- **Kick with timer:** removes the current visit and temporarily blocks new joins. Room admins can apply this to regular members.
- **Room block:** host-controlled temporary or indefinite room access restriction. Host controls → **Room blocks** shows active blocks/timed kicks, expiration dates, pagination, and confirmed unblocking.
- **Personal block:** uses the existing account-level block system, independently of room moderation. It does not remove the target from the live room or mute all of their room audio.

The original report route remains available. Screenshots in `previews/moderation` are previews of the actual shared profile-action components with fixture identities. They are not screenshots of a deployed app.

## Server changes

`20260915154941_room_profile_moderation.sql` adds private durable mutes and read-only moderation state on current members. Server time determines expiration; client timers cannot grant access. Self-unmute, mic approval, mic removal, and mic requests now use the atomic `room_mic_action` RPC. Direct client membership/mic/ban/audit writes are revoked. Muting also stops local room music publication. The host mic is never allocated to another member, and leaving/removing an admin's mic preserves their room-admin role.

Room-wide controls are limited to the host and authorized platform staff. Room admins use the target-checked member actions. Join and moderation operations share a transaction lock, and role rows are locked during permission decisions. Audits retain actor, target, action and requested expiry. The old room-session implementation is no longer directly executable by clients. Database functions use explicit grants and empty search paths; public entry points are invokers over private implementations.

## Voice and reliability

- Room state polling avoids overlapping membership, mic-request and reaction queries. Core requests have bounded timeouts and ignore results from departed room views.
- Presence confirms every five seconds. Removal/block responses end admission and tear down the voice engine. Network recovery probes the existing visit before rejoining, so a kicked visit never silently re-enters.
- Tokens expire after 60 seconds and are refreshed every 20 seconds and on SDK/foreground events. Refresh is single-flight and rechecks current room, role, ban and mute state. Authorization failures immediately turn off local capture/publication while subsequent refreshes retry.
- Late token responses and native callbacks cannot access a released or previous room engine. Disconnects and negative native join results expose a retry action. Microphone permission is rechecked on promotion.
- Long-lived entrance deduplication records are pruned, and timers, SDK handlers, audio mixing and native engine resources are released when the room closes.

These safeguards do not establish a zero-crash or 100% uptime guarantee. Native OS lifecycle limits, connectivity and provider outages still apply. The simulated 24-hour test exercises 17,280 heartbeats with one stable visit and one final leave; it is not a real-time phone soak or production load test.

## Activate this release

1. Back up the existing Snugglee database. Run **OPEN-BACKEND-UPDATE.cmd**, then review and run **UPDATE-BACKEND-3.8.8.sql** in the existing project's SQL editor. Its seven stages run in one transaction; complete stages are skipped and partial stages abort the upgrade.
2. Enable **co-host authentication** for the Agora project in Agora Console (or request it from Agora support if it is unavailable). Subscriber tokens require that provider feature to enforce publishing restrictions. Only after it is enabled, set the Supabase Edge Function secret **AGORA_COHOST_AUTH_ENABLED=true**. Keep the existing Agora App ID and certificate. The false default in `ops/server.env.example` is intentional.
3. Run **UPDATE-SERVER.cmd**. The changed functions are `agora-token` and `room-mic-control`; the helper also installs the other required release functions. Old app clients must upgrade, because direct mic writes are no longer accepted.
4. Build with **BUILD-FRIENDS-APK.cmd** in the existing Expo account. Preserve package `com.snugglee.app`, the existing project and signing key. Install the resulting standalone APK on at least two phones.
5. Complete the acceptance tests in **VERIFICATION-3.8.8.md** before opening the release broadly.

The token endpoint fails closed while the new voice-security configuration is missing. Setting the flag does not enable Agora's feature by itself. Keep it false until the provider setting is confirmed.

Database bans prevent new joins immediately after commit. Normal clients receive removals on the next successful state/presence check. An already issued provider token cannot be revoked by a database update: current tokens remain valid for their remaining lifetime (60 seconds for new tokens; up to five minutes for pre-upgrade tokens). This release does not integrate Agora's remote kicking REST API. Do not describe the local mute or database delete as instantaneous revocation of a modified client's provider connection.

## Current deployment boundary

Read-only live inspection on 15 September 2026 still reported `transaction_read_only=on`, with no `room_session`, `room_mic_action` or private timed-mute table. No live migrations, provider settings, secrets or functions were changed. The source ZIP alone does not update an installed app.

The live security adviser also reported pre-existing executable security-definer function warnings and disabled leaked-password protection. Review [function execution grants](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable) and [password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) when activating the backend. These live findings are separate from local verification of the new migration.
