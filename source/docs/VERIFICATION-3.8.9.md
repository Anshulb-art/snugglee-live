# Verification — Snugglee 3.8.9

- **109 automated tests passed**, no failures or skips. Includes the earlier 3.8.8 moderation, economy, recovery and simulated-heartbeat tests.
- TypeScript check passed. Deno type check passed for the changed `equip-style` Edge Function.
- Android/Hermes export passed: `AppEntry-76f9161cad65b91f4426d414c8fc78d4.hbc` (7,895,326 bytes). SHA-256: `5afafd3128331e5e17a1ec89aec4ef7509824932a9a1a36b3441632ffc84b5a4`.
- Isolated PostgreSQL-compatible tests applied the migration to the captured schema. Tested tier denial, repeat-claim idempotency, expiry caps, expired ownership, protected table writes, custom-ID uniqueness, staff-name reservations, foreign image-path rejection and atomic equip.
- The combined eight-stage backend upgrade was tested from the old schema, run twice safely, and tested against a partial-stage rollback. Operator-set gift prices remain intact.
- Sign-in tests cover PKCE callback origin/flow validation, cold-start markers, duplicate returns, cancellation and error recovery, Twilio/Twilio Verify refusal, and the provider setup payload. The installed Supabase SDK also generated an S256 challenge for the exact native callback.
- Actual membership component tests cover locked rewards, claim → customize → equip, a rejected alias and duplicate-submit protection. Native platform interfaces and network services are fixtures in these component tests.

## Limits

The environment's browser URL policy blocked the preview, so no new browser screenshot or visual approval is claimed. No physical Android/iOS device was available for sign-in or visual validation. Exporting JavaScript does not build/sign/install an APK, perform Google consent, deliver an SMS or test an Agora connection.

The live read-only checks on 15 September 2026 found Google disabled, Twilio Verify selected, and the new membership/equip migration absent. The live security adviser still reports pre-existing exposed security-definer functions addressed by the pending incremental upgrades; this is not evidence that the live system is hardened. No live configuration or backend writes were made.

Complete the provider, backend, signing and device steps in LOGIN-LAUNCH-3.8.9.md. The prior 24-hour heartbeat test is simulated; it is not a native endurance test or an uptime guarantee.
