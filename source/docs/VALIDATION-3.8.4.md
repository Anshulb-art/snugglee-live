# Snugglee 3.8.4 validation

## Completed locally

- TypeScript type checking passed.
- Android Hermes export completed: AppEntry-d886f3034c8802d2e043e5cb1deebb1e.hbc, 7,760,896 bytes.
- Ios Hermes export completed: AppEntry-71ddeb34ed510946ee406e9838d8e286.hbc, 7,743,177 bytes.
- 78 automated tests passed, with zero failures or skipped tests.
- Database tests exercised real SQL in an isolated PGlite PostgreSQL runtime: shared free-heart totals, retry protection after interleaved requests, host/listener access, rate/daily limits, wallet invariance, pause/closed/stale/outsider rejection, single-receipt gifting and VIP/aristocracy claims with expiry limits.
- The guarded backend-upgrade file was executed against the captured original schema, then executed again. A separate partial-stage test verified transaction rollback. These tests do not change the live Supabase project.
- Client tests covered free selection/preview, exact quantity/recipient, disabled sending with insufficient funds or no recipient, paused gifting, double taps, failed-send recovery, stale room responses, monotonic heart counts and receipt deduplication.
- Browser interaction tests rendered the actual GiftTray, MembershipScreen, GiftArtwork, TierEmblem and RoomHeartButton components using React Native Web and isolated fixtures. They verified selection, quantity, total, balance update, insufficient balance, membership claim/equip and a visible Send button at 320 × 568. Standard previews used 390 × 844. No browser page errors occurred.
- The browser CLI could not start its daemon in this workspace. The same review ran successfully through Playwright with an isolated Chromium executable. No browser dependencies were added to the app package.
- New gift artwork is vector code. All existing active entrance PNG atlases are retained without recompression or loss of resolution.

## Limits

Browser fixture data is not live account data. Native entrance and frame previews were isolated from the browser review. An actual Android APK, native animation timing, phone performance, Agora audio, billing-provider delivery and two-phone synchronization still require device acceptance.

The backend connection is read-only. The SQL upgrade, Edge Function deployment and scheduled worker setup have not been applied to the live project by this session. Backend tests use isolated databases, including a captured baseline that contains schema rather than production account records.

The current release implements tier identity, cumulative cosmetic claims/equip and room hearts/gifting. Previously described reward bonuses and priority support are not verified features and are not advertised on the replacement membership pages. Wider design polish and professional SVGA/VAP asset production are not completed by these checks.

Supabase reference: [database function privileges](https://supabase.com/docs/guides/database/functions). Implementation uses authenticated invoker wrappers with explicit grants and private definer bodies with an empty search path and server-side authorization.
