# Snugglee self-hosted voice pilot

This update adds an opt-in LiveKit room-voice path to the existing 3.9.6 Expo app. It is a source update for staging, not a completed migration, a signed phone app or an activated production service. The default voice provider remains Agora. No production data, balances, policies or functions were changed during implementation.

## What is implemented

- Native LiveKit room connection, server-authorized microphone access, listener playback, speaker mapping, reconnect controls and audio-session leases.
- A `livekit-token` Edge Function using the existing signed-in session, room admission and microphone rules. It grants only the authenticated user's stable UUID in one room, microphone-only publishing when authorized, and no client data publication. Numeric public IDs are display metadata, not authorization identities.
- LiveKit moderation through the existing durable room-audio job queue. Bans remove participants; publishing restrictions revoke server permission and mute existing microphone tracks. Provider errors remain retryable. Client role/UID/URL claims cannot grant privileges.
- Microphone request serialization and lifecycle guards for delayed permission prompts, room departure and concurrent audio cleanup.
- Bounded entrance deduplication history: 512 recent accepted events by default, plus the existing queue limit. Very old visual events may be replayed after history eviction; wallet and gift receipt idempotency remain database responsibilities.
- A pure, exact minor-unit host/agency allocation helper. It excludes supplied refunds and costs, caps combined commission rates and preserves the remainder. It does not verify purchases, record earnings, calculate tax or execute payouts.

The existing server-authoritative games, wallet, gifts, store billing, inventory and moderation remain the foundation. The unsafe illustrative `buy_item` SQL from the conversation was not substituted for the app's existing transactional routines.

## Install and review

The update archive contains `files/` with changed/new paths relative to the handover project root, plus `review.patch`, `verification.json` and test logs. Back up the existing project, compare the patch, then copy `files/` over the matching handover. Do not apply the patch as well as copying the same files. The patch was prepared against the recovered Snugglee 3.9.6 text baseline; it is not safe to apply blindly to another revision.

From `source/`:

```sh
npm ci
npm ci --prefix supabase/functions --ignore-scripts
npm run typecheck
npm run check:server
node --test --test-concurrency=1 tests/*.test.cjs
```

Deno 2 is required for server checks. Restore the original media assets before expecting the complete test suite or phone packaging to pass. The text handover did not contain binary artwork, audio, icons or signing credentials. Do not fill the missing premium assets with placeholders and treat that as quality acceptance.

## Staging configuration

Client build: set `EXPO_PUBLIC_RTC_PROVIDER=livekit`. This adds the LiveKit/WebRTC Expo plugins. Install a new native development/release build; an OTA JavaScript update or Expo Go cannot provide the new native modules. Preserve the existing app IDs, EAS project and signing lineage.

Server-only environment, using a separate staging project and voice service:

```dotenv
RTC_PROVIDER=livekit
LIVEKIT_PILOT_ENABLED=true
LIVEKIT_URL=wss://voice.example.com
LIVEKIT_API_URL=https://voice.example.com
LIVEKIT_API_KEY=<server API key>
LIVEKIT_API_SECRET=<random secret of at least 32 characters>
```

Replace the example origins with the provisioned service. Secure origins and credentials are required; configuration alone does not provision a server, TLS, TURN, Redis, DNS or regional routing. Never give these credentials an `EXPO_PUBLIC_` prefix.

Deploy the new `livekit-token` function and the matching shared enforcement helper through the affected functions, including `apply-room-moderation` and `room-mic-control`. Deploy the provider guards in `agora-token` and `game-voice-token` together. The existing bulk deployment script is not a complete LiveKit pilot rollout. `supabase/config.toml` declares the new handler's explicit session verification.

The scheduled dispatcher in `ops/install-room-audio-worker.sql` and `ROOM_AUDIO_WORKER_SECRET` must be configured and its real execution verified. Read existing installation state before running SQL; do not replay historic migrations. A short JWT lifetime does not terminate an established LiveKit connection. The client's expiry watchdog is a privacy safeguard, not the server's security boundary.

**Self-hosted token replay is an unresolved release blocker.** LiveKit's [token lifecycle documentation](https://docs.livekit.io/frontends/reference/tokens-grants/) distinguishes Cloud token revocation from self-hosted behavior: removing a participant or changing permissions does not invalidate their old self-hosted token, and the server can refresh tokens during a session. This pilot does not implement a replay-resistant admission/reconciliation service. The durable moderation queue handles recorded changes; it does not establish that a previously applied ban will be rechecked on every cached-token rejoin. Before release, implement and verify server-side rejoin enforcement against a modified client, including missed/retried events, refreshed tokens and provider outages. Do not claim that the sixty-second app token or a client timer closes this gap.

Do not run a mixed-provider migration by merely flipping one environment variable. Drain existing rooms, verify the moderation backlog and old Agora rules, deploy matched server/client versions, then admit the pilot. Provider rollback also requires draining LiveKit sessions. The current queue tracks a single active provider and does not reconcile two fleets simultaneously.

## Release blockers

1. Restore the complete original asset package. One regression test currently fails on absent entrance PNG atlases; the full app also references other binary files absent from the text export.
2. Migrate and verify room music mixing. LiveKit pilot music methods intentionally report that migration is pending.
3. Migrate standalone game voice and its revocation/lifecycle rules. Its Agora token endpoint refuses service while the server is configured for LiveKit. Games embedded in an existing live room use the room's voice context.
4. Provision and validate the actual voice service, TURN fallback, certificates, Redis, regional routing, backups, monitoring and moderation worker. Implement the server-side replay/rejoin protection described above. No paid infrastructure was provisioned here.
5. Produce signed native builds and verify compatible SDKs, foreground/background behavior, Bluetooth and wired routes, speaker control, interruptions, reconnects, mute/ban behavior and weak-network audio on real supported iPhones and Android phones.
6. Measure animation frame time, memory, heat and voice continuity with gifts/frames/entrances and games active. Select a minimum supported Android device; price alone cannot establish compatibility. Validate reduced-effects settings on weaker devices.
7. Implement a settlement ledger linking verified paid receipts, consumption, refunds and chargebacks to eligible host earnings. The helper's `cashBacked` flag must come from trusted settlement provenance; passing `true` does not establish payment. Preserve disabled withdrawals until approved commercial terms, identity checks, reconciliation and payout policy exist.
8. Run actual multi-connection PostgreSQL concurrency checks and load/failure tests for the chosen fleet. In-process database tests and mocked SDKs do not establish production capacity.

## Capacity and economics

This pilot does not establish Cuddle/Plato feature or quality parity, millions of concurrent users, a fixed monthly infrastructure cost, or after-tax profit. It refreshes room authorization every ten seconds and may update server permissions on each refresh; that conservative pilot strategy requires capacity review before a large rollout.

Self-hosting removes managed RTC usage fees, but leaves compute, bandwidth, TURN, operations and redundancy costs. Room listeners still receive outbound audio. Regional placement helps latency but does not guarantee cross-continent sub-50 ms audio or divide one self-hosted room's media load across arbitrary nodes. Regional infrastructure requires an explicitly designed deployment; no multi-region mesh is delivered by this source patch.

A financial model must separately include VAT, store/payment commissions, host and agency commissions, refunds/fraud, support/moderation, assets, development, infrastructure and applicable German company/owner taxes. The allocation helper's platform remainder is a contribution before those remaining expenses and taxes, not personal take-home profit. Approved commercial rates and measured usage are still required.

Consult `verification.json` in the update archive for the exact checks run and outstanding evidence. Keep this pilot disabled for public release until these gates pass.
