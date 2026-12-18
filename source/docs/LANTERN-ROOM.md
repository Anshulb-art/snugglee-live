# Lantern Room and Pip

This update extends the mobile source on `feature/polished-rooms-and-messaging-2026-12-17` at `cf0aab46`. The app lives in `source/`. This branch includes the room and frame artwork directly. It needs no archive restore, database migration or newly installed animation library.

## Try it with two test accounts

1. As a host, open the background picker, select **Dreams → Lantern Room** and preview the illustration. Apply it in a test room. Open the same room from discovery on another client. Rooms with a saved cover keep that cover. A host changing an existing room to a bundled JPEG uses the existing upload path. Opening the preview makes no upload.
2. Take a seat. Speak, pause and mute. Check the speaker indicator against the audio on the other phone. Switch roles and repeat. Try an empty and a locked chair. Confirm that moderator, request, report, mute and leave controls stay accessible with a long welcome and with the keyboard open.
3. Tap the bunny beside the text field. Try **Live reaction** from a seat and again from the audience. The viewer should see a temporary reaction next to the correct member. Try **Chat sticker** to send a regular message. Verify the same sticker in a direct conversation. Older clients see a readable text description. Turn off reactions and verify normal chat still works.
4. Use test receipts for roses. Successive eligible roses may form a bouquet. Check that the sender, recipient and count are correct and no other sender gets merged in. Interrupt the animation by leaving the room, then rejoin. A stale event must never trigger another gift or replay as a fresh delivery.
5. Under **My Bag → Frames → Frame Studio**, compare the six solo designs and Twin Bloom on both backdrops. Switch between full and seat sizes, then static and animated. Try one already owned, active item from the normal collection and check it again after rejoining. Previewing a design cannot grant an item.
6. In Profile, arrange up to three earned badges on the local shelf. Check the featured badge from a second account. Verify a non-owner cannot edit another member’s shelf and that a ranking portrait follows the actual ranking.
7. Test a non-royal arrival over the conversation. Confirm the room remains visible, even around transparent edges. Compare with the King and Queen cinematic treatments. Check one pass, skip, backgrounding, a second arrival and reduced motion.
8. Test Quiet view and the system reduced-motion setting separately. Open and close the room, the profile and Frame Studio on a small Android phone and on iOS. Check memory use, scrolling and audio continuity during multiple simultaneous effects.

## Behavior and release boundaries

- The theme picker has 26 choices. Existing server presets keep their keys. The two bundled JPEG rooms use the existing background field in live rooms. Saved photos and host selections remain intact.
- Live expressions use member-authored rows in the existing room reactions table. A broadcast asks clients to refresh. It carries no identity or artwork. Transient display does not delete database history. The context checks membership, freshness, room, identity and duplicate IDs.
- The six solo frames have separate static and motion identifiers. New drafts are for preview until an active listing and valid ownership exist. The shared studio does not write prices, entitlements, balances or expiry. Duo initials stay local. Public badge equipment still uses the existing featured badge. Other pins are device-local and scoped to the current account.
- This change does not install a new version on phones. It includes no live service configuration, credential changes, payments, production data changes or new store listings.

## Local checks

From the app directory, use the existing pinned dependencies and run the following commands.

```sh
npm run typecheck
node --test --test-concurrency=4 tests/*.test.cjs
npx expo export --platform android --platform ios
```

The room reaction tests use simulated participants. Database fixtures and bundle exports do not test physical audio, OS permissions, push delivery, real money, production Realtime policy or native performance. The separate server checker requires Deno 2 and the locked function dependencies.
