# Snugglee 3.8.7 verification — 15 September 2026

## Completed

- TypeScript: passed with zero errors after the final component changes.
- Automated suite: 87 passed, zero failed or skipped. Includes the existing account, gift, membership, database upgrade, room admission, queue and build safeguards. The added routing regression checks the Sovereign Gate player while preserving the limousine and Dragon Sovereign mappings.
- Android export: passed. Hermes bundle `AppEntry-46bcc8659cf51d23ef6ec43185e6b915.hbc`, approximately 7.8 MB. This validates the Android JavaScript export, not a signed native APK.
- Browser verification rendered the actual MembershipScreen, CosmeticsScreen and ProfileScreen through React Native Web. Checked at 320×568, 360×844, 390×844 and 430×844, including a long display name. No page errors or document-width overflow.
- Browser interactions checked frame preview/open/close, membership claim → equip → unequip using isolated fixture ownership, shop preview, expired-profile frame filtering, entrance completion, reduced-motion completion and unchanged room-seat coordinates while the effect plays.
- The room preview uses the actual shared avatar frame, membership badge, message bubble and entrance components in a fixture. It does not run Agora or the live RoomScreen session.
- Both new artwork files are 1254×1254 RGBA PNGs with transparent exterior pixels. The frame's center is transparent. Local previews were visually reviewed for frame alignment, readable text and modal rendering.
- A source-archive check validates each file against its SHA-256 manifest, preserves all 16 existing entrance atlases, and checks that existing Supabase sources and service-layer files match the previous release. Public environment configuration is the only environment file allowed in the archive; signing keys and private credentials are excluded.

Test profiles, mock balances and browser harness files are excluded from the app archive. Preview screenshots are labelled as fixtures in the collection guide.

## Remaining acceptance

No signed APK was built or installed in this task, and no live-server update was deployed. Real-phone frame rate, memory, battery use, accessibility text scaling, TalkBack traversal, billing and two-phone synchronization remain unverified.

After server activation where still needed, build with `BUILD-FRIENDS-APK.cmd` and use two accounts on separate phones:

1. Preview a locked reward, then claim an eligible reward and equip it. Confirm exactly one equipped item per category after navigation and restart.
2. Check the same portrait frame in My Bag, the profile, a room seat and a room member card; verify expired cosmetics disappear.
3. Send a Royal Glass message, confirm the recipient sees it, and test a long multiline message.
4. Enter with Sovereign Gate. Confirm one four-second overlay per event, unchanged room layout, correct entrant name, cleanup after leaving, and a steady reduced-motion presentation.
5. Send the Sovereign Crown gift and verify the real server debit, recipient credit and retry behavior. Previewing must not send it.
6. Measure the release APK on an ordinary supported Android phone with voice active, a populated room, gift animations and weak connectivity. Check larger system text and screen-reader controls.

The artwork package does not itself establish that Snugglee exceeds every competitor. It implements the first collection against the saved quality benchmark and exposes the remaining device checks explicitly.
