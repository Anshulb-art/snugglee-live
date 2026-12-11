# Profile collections and photo viewing

This update continues Snugglee 3.9.6 and includes the earlier room, visitor, music and entrance fixes. It preserves app identifiers, signing lineage, roles, balances and catalog item IDs.

## What changed

- Public Collections show earned badges, frames and entrances as item artwork. Frame tiles and details have empty openings rather than the member's portrait. Equipped-style previews on your own profile use item artwork too. Larger artwork slots avoid cropping frame ornaments and entrance thumbnails.
- Verified accounts use a plain blue check in avatars, identity labels, badge collections and badge details. Other achievement artwork stays unchanged. Verification is described as account verification rather than a premium rarity.
- Profile and cover photos open from their respective profile areas when a real photo is available. Viewing another member's photo does not require following or friendship. Existing authentication and profile access apply.
- Top gifters have a See all action on public and own profiles. The list shows up to 50 actual gifters for the selected recipient, ranked by coin gift value. It ignores stale responses after a recipient/account change and omits profiles the server does not return. The profile still shows a compact top-three preview.
- Repeated gifts in the latest 12 receipts share one catalog-artwork tile with their recent quantities combined. These tile quantities are not presented as lifetime totals.
- A new viewer/target cannot inherit profile content or an open photo from the preceding identity.

## Photo capture protection

Opened profile/cover photos use Expo ScreenCapture 57.0.4. The protected viewer is hosted in the app's Activity/root view; it does not put protected pixels in a separate Android Modal dialog. Photos appear only after native capture prevention succeeds. iOS app-switcher protection is also activated. Backgrounding removes photo pixels, and close/back/account changes remove the viewer before capture protection is released. Late activation, multiple openings and cleanup are serialized with distinct protection keys.

This requires a new native build with the added module. An older binary or unavailable protection shows an update/retry message and keeps the full-size photo hidden. Protected viewing on the web directs users to the native app. No photo-library or screenshot-detection permission is requested.

The protection applies to opened photos. Ordinary profile thumbnails and existing public image URLs are unchanged. It cannot prevent someone photographing the screen with another camera. Android/iPhone screenshot, recording, app-switcher and device lifecycle acceptance must still be performed on the installed native build; passing JavaScript tests is not that acceptance.

## Gift visibility repair

Migration `20261017224819_profile_gift_visibility.sql` is applied to production project `fzpokiuqrnqqlrgryfat`. Do not replay this or historical migrations there.

The former receipt policy tried to read another member's gift-publicity setting through an owner-only preferences policy. That silently hid opted-public gift collections and rankings from unrelated viewers. A narrow helper in the private schema now reads only the intended visibility decision. Preferences remain owner-only. The public branch requires an active authenticated viewer/recipient, an explicit public-gift setting, no bilateral block and no current global account restriction. Existing sender/recipient access to their own receipt history is retained. No receipt, gift, ledger or wallet balance is created or changed by this policy repair. Existing overall profile-visibility behavior is separate and was not redesigned.

Verified production: private helper uses SECURITY DEFINER with an empty search_path, anonymous execution is denied, authenticated execution is granted, the gift totals view remains security-invoker, and the earlier showcase function is unchanged. Helper definition MD5 is `ff33657a6a408cf52a29c477d0a09e23`. Security-advisor categories/counts are unchanged from before deployment: 36 informational private-table RLS notices, five existing authenticated-definer warnings and one existing password-protection warning. Existing guidance is linked in `QUALITY-FIXES.md`.

## Verification and build requirements

- Client TypeScript check passed.
- Full regression: **507 tests, 505 passed, one failed, one skipped**. The failure remains the original missing entrance PNG atlas; the skip requires real multi-connection PostgreSQL for matchmaking concurrency.
- The gift-policy migration was retested after aligning its filename with production history: **7/7 passed**. The regression reproduces the former privacy-policy failure, verifies 55 donors with the correct first 50, private/no-preference cases, blocks, account restrictions, anonymous denial and unchanged private preferences/ledger.
- New photo lifecycle tests cover protection-before-pixels, cleanup during pending activation, overlapping owners, native failures/retry, background, account changes and unsupported environments. Collection, gift aggregation, navigation and verification rendering have behavior tests.
- A React review checked hook ordering, stable event cleanup, account/recipient request boundaries, accessible actions and virtualized lists. No physical-device result is claimed.

Restore the missing original artwork listed in `missing-original-assets.json` before creating the signed phone build. Use the existing Expo/EAS project and signing credentials. The earlier deferred-registration switch stays OFF until the updated registration client is distributed and accepted. Agora remains the default voice provider.
