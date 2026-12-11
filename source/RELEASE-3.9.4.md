# Snugglee 3.9.4 — live rooms and real game matching

## Delivered

The Games tab opens a dedicated lobby. Choose Free, Coins or Crystals and find actual players across Snugglee without first joining a voice room. Two-player games match two accounts; team/party games retain their required four seats. Creating a voice room with friends remains available. Searches, membership, turns, private hands, chat, fees and refunds are server-authoritative.

The catalogue contains 25 games. New Pool uses deterministic server physics for collisions, cushions and six pockets; it supports legal breaks, solid/stripe assignment, fouls, ball in hand, called eight-ball pockets and correct win/loss outcomes. The client interpolates bounded server replay data. Existing games received concrete interaction fixes, including continuous drawing input, directly tappable Ludo pieces, usable Carrom aim/power controls, clear card pips and promotion choices, and wheel-result animations.

Game voice is optional and starts as listening with the microphone off. The mic has its own explicit consent control. When a live room is active, games reuse its voice connection; Voice off self-mutes and silences remote audio without leaving the room. Independent music controls remember each game's setting, and music volume lowers while voice is active. All 27 bundled scores are original and fully decoded during validation.

Rooms have a compact seat grid, quieter frames and small level labels, consistent gift presentation and one-shot entrance events. The event queue is bounded and ignores stale completions. Motorcycle and Blazing Motorcycle are original transparent assets with four-second native animation, reduced-motion handling and existing server-controlled acquisition/equipping. Ordinary profile and avatar interactions remain connected to their established flows.

## Production deployment

Applied to the existing Snugglee production backend on 20 September 2026:

| Migration | Recorded server version |
| --- | --- |
| Multiplayer game hub | 20260920222903 |
| Expanded game catalogue | 20260920222910 |
| Global matchmaking and Pool | 20260920222948 |
| Motorcycle entrances | 20260920223034 |
| Account deletion trigger guard | 20260920223617 |

Deployed `game-hub` version 1, `game-voice-token` version 1 and `presence-worker` version 6. The existing every-minute presence schedule remains active. The live-room snapshot RPC is present. Direct anonymous/authenticated access to full game state, matchmaking internals and voice authorization RPCs is denied; authenticated Edge handlers derive the user from the validated bearer session.

Current entry settings are Free, 10 Coins, or 1 Crystal per player. Currency choices are entry tickets, not prize pools. Searches do not charge; a full table captures all entries atomically. Interrupted/abandoned or cancelled matches refund entries once. Resignation is not refunded. No existing user balances were manually altered during this deployment.

## Verification results

Full regression run: **307 passed, 0 failed, 1 skipped** across 308 tests. App TypeScript and Deno checks for all three deployed Edge functions passed. Expo produced the Android JavaScript/Hermes bundle successfully: 3,490 modules and 96 assets. This export is a build-input check, not a signed APK.

## Verification boundaries

- App TypeScript and rendered component tests cover the game lobby, stale requests, cancellation/matching races, music preferences, voice lifecycle, gifting and entrance queues.
- Database and actual Edge-handler-to-database tests cover a completed game, hidden hands, all 25 game entry modes, duplicate requests, restrictions, block filtering, cancellation/refunds and account deletion.
- Browser checks use actual React Native components through React Native Web with isolated test data. They verify phone-width layout and interaction, not a connected four-phone production session.
- Pool has 18 dedicated physics, rule and native-component checks.
- All 27 audio files fully decode as stereo 44.1kHz AAC with distinct content and no clipping.
- Production RPCs and endpoint authentication were probed; the probe database transaction was rolled back.

A physical Android multiplayer voice session, OS background recovery, speaker/Bluetooth routing, codec loop timing and device frame-rate/load testing have **not** been certified here. Native PostgreSQL multi-connection concurrency testing is included but skipped in this environment because no local PostgreSQL server is available; transaction, unique-index, retry and compare-and-swap behavior is covered by the database tests. Thirty-second game voice tokens bound already-issued token access; immediate server-side Agora revocation against a modified client requires the separately configured Agora moderation service described in the existing room-release notes.

The existing backend advisor also reports pre-existing [public SECURITY DEFINER endpoints](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) and [disabled leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). New game tables are deliberately private, deny client access and expose only the authenticated game service. No broad security certification is claimed.

## APK and source

The new assets and UI require an app update. This source package is not an APK. `BUILD-FRIENDS-APK.cmd` submits a signed build to the user's existing Expo project and downloads its result. Expo CLI reported **Not logged in** in this workspace, so no cloud build was submitted and no signed APK was produced here. Keep the existing Expo project, configured public build environment and Android signing key.

The Android source ZIP omits only the separate historical Flutter migration project and reproducible dependency/build folders. The complete canonical source archive retains the Flutter directory. Neither archive contains node_modules or newly created private credentials.
