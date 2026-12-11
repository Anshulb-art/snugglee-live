# Motorcycle entrance and identity update

Two original, bundled transparent renders are available through the existing Cosmetics catalogue:

| Item | Stable SKU | Access | Duration |
| --- | --- | --- | --- |
| Motorcycle | `entrance_motorcycle` | 2,999 coins or eligible VIP 4 membership | 30 days |
| Blazing Motorcycle | `entrance_blazing_motorcycle` | 5,999 coins or eligible VIP 6 membership | 30 days |

The database is authoritative for purchase, wallet debit, ownership, expiry and equipment. The migration reuses `acquire_cosmetic`, `user_cosmetics` and `equip_member_style`. It adds no parallel inventory tables and grants no inventory automatically. Existing owner/super-admin free access remains. Admin/Official free cosmetic access is limited to frames; it no longer grants free vehicles, themes or bubbles. Existing paid or awarded ownership is preserved.

Apply `supabase/migrations/20260920221639_motorcycle_entrances.sql` with the other pending release migrations before publishing the updated client. Do not run a database reset against production. The installed app also needs this version's two local PNG assets and renderer. No VAP/SVGA runtime is required: the source files are honest PNG assets, animated by the native driver.

`MotorcycleEntrance` is an isolated four-second transparent overlay. Its transform cannot change the room layout. Both entrances decelerate into a short central reveal and accelerate out. Blazing uses six fixed ember particles; no unbounded emitter or per-frame React state loop is used. The image must load before playback begins. Completion and errors are delivered once, cleanup stops playback, and a watchdog prevents a missing native completion from holding the room queue. Reduced motion removes traveling, scaling and particles; previews remain static and live entrances fade.

The store previews use the actual motorcycle art. The room and previews share the same SKU resolver and renderer. No Cuddle, Viya or WePlay graphic was extracted or bundled. Original image-generation prompts are saved in `motorcycle-pool-art-prompts.json`.

Identity styling is restrained at room size: small frames omit the large side ornaments, milestone crests stay stationary with a narrow perimeter highlight, speaking pulses have lower amplitude, and levels use compact `LV.`, `HLV.` and `GLV.` chips.

Validation: `tests/motorcycle-entrance.test.cjs` exercises SKU routing, image readiness, native animation setup, once-only completion, listener cleanup, static reduced-motion previews and failures. `tests/database-motorcycle-cosmetics.test.cjs` applies the migration twice and checks debit deduplication, exclusive equip, expiry, insufficient balance, role differences and anonymous denial against the database harness.

Browser verification used the actual React Native room, gift, motorcycle, avatar and level components through React Native Web in an isolated development harness. Room, gifts and motorcycle previews had no horizontal overflow at 390 px; room and gifts also passed at 320 px. Chromium reported no runtime page errors. A live Blazing Motorcycle overlay completed and unmounted while both the mic stage and bottom control bounds remained exactly unchanged. Screenshots and machine-readable results are in `docs/previews/3.9.4/`. These browser checks validate layout and component behavior; they do not establish Android device frame rate, background audio behavior, or deployed-server readiness. The fixture data and stubbed network/voice providers were used only in the isolated verification harness.
