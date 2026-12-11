# Snugglee 3.8.6 — community and membership presentation

This is a source release. A compiled, signed Android APK must still be created with BUILD-FRIENDS-APK.cmd in the existing Expo account. The friends profile embeds the app code and does not require Metro or a shared Wi-Fi network.

## Why room access failed

Read-only inspection of project fzpokiuqrnqqlrgryfat found no public.room_session(uuid,text,jsonb), no public.membership_cosmetics table and no public.release_settings table. This directly explains the screenshot and the empty reward collections. The connection reported transaction_read_only=on. No live migration or deployment was performed.

The app now preserves the server error code. Password entry appears only for a genuine private-room admission response. Server outages, locked rooms and blocked access retain their own behavior. No admission check, host lock, ban or invitation rule is bypassed.

OPEN-BACKEND-UPDATE.cmd copies UPDATE-BACKEND-3.8.6.sql and opens the existing project's SQL editor. The administrator reviews and runs it there. This bundle contains the same six tested incremental migrations as 3.8.5; there is no new migration or economy change in 3.8.6. It skips complete stages and rejects partial stages, in one transaction. Run UPDATE-SERVER.cmd afterwards. Existing provider secrets and worker schedules still need to be configured as described in RELEASE-3.8.5.md. Keep the original Expo project, Android package and signing key.

## Profile and cover photos

An existing photo opens full-screen with its original proportions. Zoom steps are 1×, 2× and 3×; the enlarged image scrolls horizontally and vertically. Close controls and Android back dismiss the viewer. Loading errors show a retry action. The viewer requests no gallery or camera permission and does not save a copy to the device.

Your own avatar opens the viewer; Edit profile remains the separate editing action. The cover also opens full-screen and retains Edit cover. Room member-card and Moment-author avatars are explicitly enabled for photo viewing. Live seat taps continue to open the member card. Existing upload, byte validation and verified URL persistence are preserved.

## Membership design and rules

VIP uses an amethyst palette; Aristocracy uses warmer bronze and gold hero tones. Both retain distinct emblems for all eight levels. The selected level shows its cumulative coin requirement, current progress, benefit details, unlock comparison and eligible reward collection.

Benefits are generated from the active membership reward catalog, alongside the implemented emblem and name accent. Individual explanations cover frames, entrances, chat bubbles and microphone styling when those rewards exist. Previews, claims and equip actions use the existing ownership services. Higher tiers include earlier eligible collections. Expiry remains server-validated.

One verified base coin purchased earns one VIP point; bonus coins are excluded. One eligible non-system coin gifted earns one aristocracy point. Requirements are cumulative, not a second purchase fee. Crystal gifts and free hearts do not increase these points. No new discounts, recurring rewards, paid privileges or moderation exceptions are advertised or granted.

### Existing default thresholds

The UI queries current server values and preserves operator changes. These are the original seeded defaults:

| Level | VIP base coins purchased | Aristocracy title | Eligible coins gifted |
|---|---:|---|---:|
| I | 1,000 | Patron | 10,000 |
| II | 5,000 | Noble | 30,000 |
| III | 15,000 | Baron | 80,000 |
| IV | 40,000 | Count | 200,000 |
| V | 100,000 | Marquis | 500,000 |
| VI | 250,000 | Duke | 1,200,000 |
| VII | 600,000 | Prince | 3,000,000 |
| VIII | 1,500,000 | Sovereign | 7,500,000 |

## Moments

The feed renders a small window of posts at a time, with Discover, Photos, Videos and My moments filters. It includes pull-to-refresh, pagination, loading, empty and failed states. The separate composer keeps a draft while closed, until leaving Moments; a successful post clears it. Upload errors preserve it. Existing visibility, deletion and reporting checks remain enforced.

Author photos and image attachments use the shared viewer. Like, comment and gift controls are compact. The full illustrated coin/crystal gift tray replaces text-only coin buttons. This fixes crystal gifts incorrectly appearing as zero-coin gifts. Moment gifts are quantity one to match the existing atomic server endpoint. Failed attempts reuse the same request key for that selected post/gift; retries do not duplicate confirmed charges. Gift success is not reversed by a later wallet-refresh failure.

## Public design references

Reviewed public store descriptions and promotional screenshots from [Cuddle/Oohla](https://play.google.com/store/apps/details?hl=en&id=com.yuhuankj.tmxq), [Viya](https://play.google.com/store/apps/details?hl=en&id=com.kinkey.vgo) and [WePlay](https://play.google.com/store/apps/details?hl=en&id=com.wejoy.weplay). Their current logged-in membership pages and exact VIP/aristocracy pricing were not available for verification. No competitor APK was installed or reverse-engineered. Snugglee uses its own layout, artwork and economy; reference screenshots are not shipped in this source archive.

See VERIFICATION-3.8.6.md for checks and remaining phone acceptance.
