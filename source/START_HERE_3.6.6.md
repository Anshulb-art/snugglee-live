# Snugglee 3.6.6 — profile photos and distinct room entrances

## Start this version
1. Stop the previous Metro terminal with Ctrl+C.
2. Extract this ZIP into a NEW folder. `package.json` and `START-SNUGGLEE.cmd` are directly inside it.
3. Double-click `START-SNUGGLEE.cmd`. Open the existing development client and connect to this new Metro server.
4. Scroll to the bottom of Profile and confirm **Snugglee · 3.6.6**. If another version appears, the phone is still using the old bundle.

## Photos
Choose a profile or cover photo in Edit profile. Wait for **Photo saved.** Each image now saves immediately; the Save button applies the text fields separately. A failed profile write cannot be presented as a successful photo change.

The upload sends actual image bytes, writes only avatar_url or cover_url on the signed-in user's row, and verifies the returned URL. A fresh object path prevents an old cached image from replacing the new picture. No privileged client credentials, authorization changes, or storage-policy changes were added.

The auth listener now returns before asking Supabase for another session. Its previous nested asynchronous request could deadlock the auth lock and stall subsequent network requests.

Read-only verification on the configured live backend confirmed that avatar_url and cover_url already exist. No SQL is needed on that backend for this update. The optional migration `0020_profile_cover_column.sql` repairs the missing cover field in the bundled starter scripts for other installations; it was not executed remotely.

## Entrances
All 16 catalog entries returned by the live backend have distinct mappings: Neon Hypercar, Aurora Private Jet, Sovereign Limousine, Star Cruiser, Infernal Rider, Thunder Hypercar, Celestial Dragon Rider, Storm Titan, Angelic Ascension, Shadow Reaper, Royal Yacht, Heavenly Pegasus, King's Arrival, Galaxy Portal, Blossom Love, Phoenix Rebirth.

Store and room share one resolver using both SKU and name. Unknown future items display “Animation unavailable” in the store instead of silently becoming a car.

Each effect uses its own transparent 16-frame PNG atlas and a four-second playback window. Fantasy subjects have their own moving wings, petals, cloth, lightning, or particles. The chat screen has no entrance transform. These generated sprite sequences are prototypes with possible frame-to-frame drift, not professionally authored SVGA/VAP files. The existing native renderer adapter remains available for later replacement.

Purchase, VIP, ownership, and equip services are unchanged. Equip the item in My Bag, then leave and re-enter a real live room. Self entrance playback waits for membership and equipped data, but no longer waits for music/chat panels or voice connection. A new visit can play again. If an entrance query fails, tap the visible error banner and send its exact message.

## Verification and remaining checks
28 local regression tests passed (`node --test tests/*.test.cjs`, Node 24). They exercise the actual extracted upload, auth-listener, room-loader, and trigger functions with mocks, plus catalog mappings and atlas format checks. The auth test checks that refresh runs after the callback releases its lock; photo tests include rejected profile writes; room tests include pending music, delayed cosmetics, re-entry, blur, and opaque SKUs.

Live read-only REST checks confirmed the catalog and photo-field availability. No signed-in photo write, mobile build, full TypeScript compilation, or Android playback was verified here. Check avatar and cover persistence after restarting the app, then equip an entrance and re-enter a room. Other members' entrance visibility still depends on the deployed user_cosmetics read policies and polling; this release does not change those policies or add a synchronized event broadcast.

The generated artwork prompts are in ARTWORK_PROMPTS_V6.json and ARTWORK_YACHT_V6.json. Assets are bundled under assets/entrances/atlases. This guide supersedes earlier release notes where behavior differs.
