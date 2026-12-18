# Themes, backgrounds and microphone seats

Hosts open **Themes & room settings** in the live room menu. The appearance controls affect the room for all viewers who have the updated app. Changing the appearance leaves the microphone count, permissions, mute state and occupied seats alone.

| Choice | Behavior |
|---|---|
| Theme | Peach FM, Jade Pavilion and Slipstream change the header, microphone controls, chat and accent colors. All three are free. |
| Background | Pick from 29 presets or keep a personal photo. **Also use the matching background** is off by default. Check it to replace a photo or preset with the recommended artwork when applying a style. |
| Normal seat | Every empty open guest seat shows a plus sign. A locked seat shows a lock. Normal is always available, including in Quiet view. |
| Seat designs | Lotus cushion, Studio sofa and Race seat each unlock permanently for the purchasing host's account. A guest never needs to own an item to use a mic. Existing join and moderation rules still apply. |

New rooms use Peach FM and Normal. The migration leaves existing background URLs and scene keys alone. Reopening a primary room preserves its selected theme and seat look. If a host chooses a different background when reopening, the existing creation flow clears a previous photo after admission.

## Data and deployment

This branch includes the native client, local artwork, database migration and tests. The standalone demo under [design/room-directions](../../design/room-directions) uses simulated coins. Its state clears on reload.

1. Review the initial price of **500 in-app coins per seat design** before release. It is a proposed amount. The native picker reads the price from the server.
2. Apply [20261218110000_room_seat_styles.sql](../supabase/migrations/20261218110000_room_seat_styles.sql) after the earlier room and wallet migrations in a test environment. The two new columns in the existing room snapshot make the native editor available. On older servers the client skips the new editor and still displays normal seats.
3. Test once as host and once as guest, then switch accounts. Check a custom photo, moderation lock, an invite, Quiet view, a voice call during a style change, a price change before confirmation, and a purchase interrupted by a lost connection. Run these checks on Android and iOS before release.

The server checks the buyer and quoted price, serializes purchases and records wallet debit, ledger entry and ownership in one transaction. Repeating an owned purchase charges zero. Applying the look is a separate host-authorized operation. If that operation fails, the purchase remains in inventory and can be applied again for free. Setting the background argument to null preserves the current scene and photo. The app keeps the existing upload path for Sky Loft and Lantern Room.

## Local verification

From the source folder with dependencies installed, run the following against a disposable PostgreSQL instance using the repository test harness and SNUGGLEE_TEST_DATABASE_URL.

```sh
npm run typecheck
node --test --test-concurrency=3 tests/room-*.test.cjs tests/live-room-*.test.cjs tests/database-room-*.test.cjs tests/premium-room-controls-native.test.cjs
npx expo export --platform android --platform ios
```

The exports are JavaScript and asset bundles. They do not install or publish a signed app.
