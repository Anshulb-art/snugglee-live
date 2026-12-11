# Snugglee 3.8.6 verification — 15 September 2026

- TypeScript: passed, zero errors.
- Automated suite: 86 passed, zero failed, zero skipped. Includes existing photo upload, native/build safeguards, ownership, account privacy, database upgrade and admission checks. Added regressions preserve the server-unavailable error code without admitting the user, restrict Moment gift quantity to one, and verify crystal Moment gifting debits only crystals exactly once on retries.
- Database tests use an isolated PostgreSQL-compatible PGlite engine and the captured old schema. The six-stage SQL upgrade was tested from the old schema, on a repeat run and with a partial stage. These are not live-server execution or real PostgreSQL deployment results.
- Android export: passed. Hermes output AppEntry-0882afffafee99b1924519a4f5aa2cc1.hbc, approximately 7.8 MB. A JavaScript bundle is not a compiled APK.
- Browser fixture checks: actual React Native components rendered through React Native Web at 390×844 and 320×568. Checked service-unavailable versus private-room password UI, all eight coin thresholds, individual benefit details, author-photo opening, 2× zoom, photo failure/retry controls, composer posting and My moments. No page errors. Test fixture posts and balances are not included in the app.
- Reviewed screenshots for membership, Moments and narrow phones. The filter rail scrolls on narrow screens; membership tables use rows instead of eight squeezed columns.
- No additional native module or image asset dependency was introduced. The packaging check preserves all 16 entrance atlases and existing Edge Function sources.
- Live backend inspection found the missing room-session function and membership reward table. Its connection was read-only, so the live backend remains unchanged.

## Still requires a real phone and server activation

Run the supplied upgrade SQL and deploy the functions, build the signed friends APK in the existing Expo account, then install that APK. No Expo build credentials or Android native build toolchain were available here, so no APK, APK size, signed installation or physical-phone success is claimed.

On the phone: open an own profile photo and cover, another member's photo from their room card and Moment, zoom and drag, test Android back and a failed image URL. Check gallery selection, upload persistence and restart. Post a Moment, add/delete a comment, like/unlike and send a coin gift and crystal gift. Confirm server debits and retry behavior. Check VIP/Aristocracy costs, previews, claims, equip and expiry with both eligible and ineligible accounts.

On two phones using different networks: create/join a public room, use a real private-room password/invitation, verify voice, host and listener entrance playback, gift animations and room hearts. The new error screen is not evidence that room service has been deployed.
