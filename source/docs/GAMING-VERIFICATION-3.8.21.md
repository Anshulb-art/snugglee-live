# Gaming verification — source update 3.8.21

Historical v59 verification. See `GAMING-VERIFICATION-3.9.0.md` for the current release; the eight baseline test failures described below have since been resolved.

## Observed results

The new gaming test gate passed **34 tests, zero failures**:

| Layer | Tests | Covered behaviour |
|---|---:|---|
| Pure rules and match lifecycle | 18 | Chess checkmate, castling, en passant, repetition; legal/illegal turns; wins/draws; Reversi auto-pass; Dots extra turns; Jackaroo capture, protection, exact entry, backwards, split seven, swaps, partner control, victory, discard/deal; hidden hands; price consent and stale versions |
| React Native component harness | 8 | Six boards emit legal moves, spectators cannot play, music persists and pauses, two mounted clients create/join/start/play Chess |
| Database integration (PGlite) | 8 | Service-only RPCs, private tables, account/room access, reconnect, idempotent moves and starts, atomic insufficient-funds rollback, Coin/Crystal debits, cancellation/room-close/timeout/account-delete refunds, identity redaction and price-race protection |

`npm run typecheck` passed. Deno 2 checked the new `game-hub` function and changed `presence-worker` successfully. An Android production JavaScript/Hermes and assets export succeeded. An export is **not** a signed APK, emulator run, real-device test or deployment.

The full existing test suite has **eight failing profile/layout test cases**. All eight also failed when the same test files were run against the unmodified v58 source archive with the same installed dependency versions. They cover profile-photo upload mocks, saved-photo refresh, profile visual assertions, the Live navigation icon assertion and missing-profile recovery. They were not altered to make the gaming work appear green. Resolve these existing failures before claiming the whole product passes its regression suite.

## Not verified here

The final full-suite run reported 173 tests: 165 passed and the same eight baseline failures remained. The separate gaming gate remains 34/34.

- Production deployment, real Supabase Edge HTTP requests, live JWT expiry/refresh, real PostgreSQL concurrent sessions, load or penetration testing.
- Native layout screenshots, keyboard/device safe areas, accessibility screen-reader output or touch ergonomics on physical phones.
- Agora coexistence with local game music, Bluetooth, phone calls, Android/iOS audio interruptions or sustained background/reconnect behaviour on hardware.
- A visual browser test was attempted using the actual board components in a React Native Web harness. No browser binary was installed, and its download failed with timeouts/502 errors. **No visual pass is claimed.** The mounted-component tests do exercise interactions but do not replace rendered-device checks.
- APK/AAB signing, store review, real-money eligibility or any win-based virtual-currency prize economy.

## Reproduce

```sh
npm ci
npm ci --prefix supabase/functions --ignore-scripts
npm run test:games
npm run typecheck
npm run check:server
npx expo export --platform android
```

The default database tests use an isolated in-memory PGlite database. To run the database gates on isolated native PostgreSQL, provide `SNUGGLEE_TEST_DATABASE_URL` with a loopback test server, then run `npm run test:postgres`. The harness refuses non-loopback database URLs. Never point destructive test fixtures at production.

## Security and recovery design

Match state is private to server-side functions. Authenticated users cannot SELECT another player's hand or invoke service-only commit/refund RPCs. The Edge handler obtains the actor from verified authentication, never from an actor ID supplied in JSON. The server reducer computes legal moves and results. Request UUIDs deduplicate retries; compare-and-swap versions prevent stale moves. Each match uses a room advisory lock, while wallet rows lock in user-ID order. Entry capture and its ledger records are one transaction. Refund receipts are marked once under the match lock.

Read requests are limited to 120 per account per minute. Polling is suspended when the game screen is hidden or the app is backgrounded. The client rejects older response sequences and invalidates in-flight reads when room/account/visibility changes. The persisted music preference is versioned, and the game does not override the voice session's global audio mode.

The React review influenced the request-race guards, stable move callback, memoised board, lifecycle cleanup, accessible board labels and explicit disabled states. The Supabase/Postgres review influenced private-state storage, explicit actor checks, service-only wrappers, indexes, wallet locking and idempotency. These are implemented safeguards, not proof that a public paid launch needs no further testing.

## Release decision

Keep `paid_enabled=false` until the four-device checklist in `START-GAMING-3.8.21.md`, real PostgreSQL contention tests and economy-policy review are complete. Free staging play can be used to collect rule and usability feedback. Do not market this source as the complete requested catalogue: only the six new board games and the existing free room activities are included.
