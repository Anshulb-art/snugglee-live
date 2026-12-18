# Pool cues · 17 December 2026

Players can own several cues for 8-Ball Pool and choose which one they hold.

## Rules

- **A cue is a look, nothing else.** Aim, power and physics are the same for every
  cue. `game-pool.ts` and the match code are untouched, and the server never
  learns which cue a player holds.
- Everyone has the **House Cue**. It is not sold and not stored.
- Cues are ordinary shop items of the new type `pool_cue`. Buying, claiming and
  equipping go through the functions the shop already uses (`purchase_cosmetic`,
  `equip_member_style`), so wallets, the ledger, passes and membership rewards
  behave exactly as they do for frames and entrances.

## The first nine cues

| Cue | How to get it |
| --- | --- |
| Maple Classic | 600 Coins |
| Midnight Carbon | 1,500 Coins |
| Crimson Flame | 2,800 Coins |
| Royal Gold | 5,500 Coins |
| Emerald Inlay | 300 Crystals |
| Ocean Wave | 550 Crystals |
| Neon Pulse | 900 Crystals |
| Rose Quartz | 120 Crystals for a seven-day pass |
| Member's Ivory | Included with VIP 1 and above |

The prices are a starting point. Change them in
`20261217200100_pool_cue_catalog.sql` before it is applied, or in the
`cosmetics` table afterwards. Applying the migration again never overwrites a
price.

## Where things are

- `src/gaming/poolCues.ts`: each cue's look, how a shop row reads, and the data
  calls. No app imports, so it is tested with a stand-in client.
- `src/gaming/PoolCue.tsx`: draws a cue, and the context a table uses to ask
  which cue a player holds.
- `src/gaming/CueShop.tsx`: the shop sheet and the provider that loads cues and
  buys them. The provider is mounted once in `AppContent.tsx`.
- `src/gaming/PoolBoard.tsx`: aims with the viewer's cue, shows each player's cue
  on their card, and has a CUES button on the viewer's own card.

To add a cue: add its look to `poolCues.ts` and a row with the same SKU to the
`cosmetics` table. A SKU the app does not know is drawn as the House Cue.

## Open

1. **The other player's cue is shown on their card, not on the cloth.** The table
   does not send aiming to the other player, so there is nothing to draw their
   cue along during their shot.
2. **The message after a purchase says "Open My Bag".** That text comes from the
   shared inventory trigger. Cues are chosen from the pool table, not from My Bag.
3. **Not built:** sending a cue to a friend as a gift, limited-time discounts,
   bundles and a free daily item. The shop has no mechanism for these yet.
4. **Checks.** `tests/pool-cues.test.cjs` and `tests/database-pool-cues.test.cjs`
   run without a device. The two existing pool screen tests need
   `react-test-renderer`, which could not be installed in the review sandbox,
   and nothing was tried on a phone.

## Deploy

Apply `20261217200000_pool_cue_type.sql`, then
`20261217200100_pool_cue_catalog.sql`. No server function changes. An app
build without this change ignores the new items.
