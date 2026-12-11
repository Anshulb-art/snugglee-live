# Snugglee 3.8.8 verification — 15 September 2026

## Automated checks

- Full Node suite: **98 passed, zero failed or skipped**. Database checks run against isolated PGlite with the captured schema and all seven migrations; no production data is mutated.
- TypeScript: zero errors.
- Deno checks: both changed Edge Functions pass type checking against the pinned dependencies.
- Android/Hermes export: successful. This checks bundling, not installation or native stability. The generated filename and byte size are recorded in `release-validation.json`.
- Database moderation scenarios: host/admin/peer/platform-owner hierarchy, active membership, timed and indefinite restrictions, invalid timers, stale targets, self-unmute and mic-approval bypass attempts, rejoining while muted or banned, expiry, consent-based unmute, direct-write denial, audit records, personal blocks and room-wide control restrictions.
- Upgrade bundle: old-schema installation, repeated application, and partial-stage rollback.
- Voice hook tests execute the actual hook with a mock native engine: publisher demotion stops mixing/capture, failed authorization mutes, recovery preserves server self-mute, concurrent renewal is deduplicated, and late responses/native callbacks cannot touch a released engine.
- Session lifecycle: lost connections, expired leases, kicked-session recovery, unmount during join, and **24 simulated hours** (17,280 heartbeat calls) with a single stable visit and one leave. No claim of a physical 24-hour run.
- Browser check renders the actual `ProfileActionsButton` and `RoomMemberActions` through React Native Web. Host/admin/peer menus, timer confirmation, personal block/unblock, server-error handling, 320/360/390/430-pixel widths and minimum 48-pixel targets passed with no page errors or width overflow. Fixture callbacks replace network writes; this is not a full live RoomScreen or Agora browser test.
- Existing entrance tests still pass after the polling changes. Existing Sovereign artwork and all 16 entrance atlases are preserved byte-for-byte in the source archive.

## Required live/device acceptance

No signed APK was produced, and the connected backend is read-only and not upgraded. The following require backend activation and actual phones:

1. Host, room admin, second admin and regular accounts: inspect each target's three-dot menu, then verify the same restrictions through attempted server calls. Host can kick a room admin; admin cannot kick host or peer.
2. Mute an active speaker. Confirm both phones show the restriction, microphone capture and room music stop, and self-unmute/rejoin/mic requests cannot bypass it. Release the mute and verify the microphone stays off until the member unmutes.
3. Use a five-minute timed kick and room block. Confirm the member leaves, cannot return before server expiry, and can return afterwards. Verify indefinite block → host block list → unblock, including multiple list pages.
4. Apply a personal block and unblock. Confirm existing account-contact restrictions without giving the blocker room-moderation privileges.
5. Confirm Agora co-host authentication using an audience token: changing the SDK client role alone must not publish audio. Test old-token expiry and allow a five-minute pre-upgrade-token drain window.
6. Run a **real 24-hour release-APK soak** on supported Android devices: foreground/background transitions, screen lock, Wi-Fi/mobile handoff, airplane mode, token renewal, room removal during reconnection, app restart and sustained room activity. Observe memory, battery, audio routing and ANRs/crashes. Record actual results rather than treating the simulated test as this gate.
7. Test maximum supported font size, TalkBack order, narrow screens, Android back dismissal and double taps during slow/failed moderation requests.
8. Monitor deployed function errors/latency, database connection pressure, presence expiry, provider health and client crash/ANR reports. Exercise a restore/rollback plan and configured presence-worker schedule. Alerting, production capacity/load tests and on-call coverage have not been provisioned in this task.

Native UI behavior, microphone hardware, continuous background capture, real concurrency/load, production availability and provider configuration remain unverified. There is no zero-crash or continuous-uptime certification.
