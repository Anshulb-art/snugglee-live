Current package: 3.8.4. Also complete the private-room, presence, quote and event scenarios in docs/RELEASE-3.8.0.md.

# Required device acceptance

Run on a newly built 3.8.4 standalone preview APK against the updated staging backend. Use two ordinary accounts plus a separate owner/admin account. Record device/OS, build ID, observed result and any error. Owner unlimited spending must not stand in for a paid-user test.

| Test | Pass condition |
| --- | --- |
| Standalone startup | Install the new preview APK, close Metro and launch from the phone home screen. Reach login/profile without the development launcher. Force-close and repeat with the laptop switched off. With no network, show a useful loading/error state without a native crash. |
| Package size | Record the APK bytes, device architecture, artifact checker report and installed storage separately. Compare equivalent build types; source ZIP size is not APK or Play download size. |
| Profile photo | Pick a JPEG/PNG, save, leave/return, force-close/reopen and sign out/in. The same photo remains visible. Cancel and deny access without losing the old image. |
| Cover photo | Repeat independently, including selecting a second cover during a slow refresh. Confirm the new cover remains after restart and no black layer or duplicate gear/badge covers it. |
| Small-screen layout | Profile tabs and Live button labels remain readable with Android navigation buttons and gesture navigation; keyboard and large font sizes do not cover save controls. |
| Own-room entrance | Equip each desired entrance, enter your own stream and verify visible movement for four seconds with the room stationary. Verify the same with delayed/offline voice connection. |
| Other-room entrance | Join another phone's room. Joiner sees their own effect; other phone sees the correct user/effect after membership refresh. Enter with two other users close together and check ordered playback. |
| Entrance interruption | Leave during playback, return, equip a different effect, test expired/no equipped item, then replay. No old-room effects or stuck overlay. All sixteen variants must be checked visually. |
| Voice basics | Host and listener use separate devices. Approve/request/remove seats, mute/unmute, host mute and room closure; listeners never publish unintentionally. |
| Voice resilience | Test wired/Bluetooth/speakerphone, phone interruption, background/foreground, Wi-Fi/mobile switch and at least ten minutes of voice/token renewal. Test music broadcast, pause and volume from the listener device. |
| Gifts | Ordinary sender pays once, recipient diamonds match the catalog, retry the same failed request and verify no double charge. Insufficient funds, missing membership, self-gifting, blocked recipient and closed room are rejected. Owner gifts never increase withdrawable diamonds. |
| Store | Only actual configured store products/prices appear. Test checkout cancel, pending delivery, duplicate/reordered webhooks, refund after spending, subscription expiry and restore. Confirm the correct signed-in UUID receives the entitlement. |
| Social | Publish text/photo/video; other account can view allowed posts, like/comment/gift. Private/friends/blocked access remains correct, including signed media URLs. Delete a post and verify its media cleanup. |
| Messaging | Send each media type and play within the conversation; pause after leaving. Test nobody/friends/blocked permissions and unauthorized message translation. |
| AI | Missing keys show unavailable; configured translation returns text; generated drafts need user confirmation before sending. Public text moderation creates one current flag and an admin can review it. |
| Games | Two phones join each game, see the same state and result, reject wrong/stale turns, and retain voice while the game modal is open. Test host end and a player disconnect. |
| Push | On a physical phone, allow/deny, background app, receive, open, disable/reopen, sign out/switch account and invalidate a token. Confirm receipt handling and no private message body on the lock screen. |
| Admin | Ordinary users cannot execute admin actions or approve verification. Staff authority restrictions, review reasons, audit entries, reports and support replies work. |
| Withdrawal workflow | On staging only, reserve/retry/reject/retry; diamonds move once. Self-approval, unverified/system/restricted accounts and missing actual payment references are rejected. Do not enable real withdrawals without the remaining provider/fiat-quote work. |
| Deletion | Use a disposable ordinary account with posts/media/messages. Require recent sign-in and DELETE; block unresolved payouts. Verify Auth/profile/media removal and reviewed financial retention. Owner deletion stays protected. |
| Recovery | Restart during slow requests; server failures preserve saved profile data, do not mint balances and present a retry/support path. |

Stop release on crashes, black screens, invisible entrances, wrong charges, unauthorized data access, mic-role failures, missing paid entitlements or failed deletion. Capture the exact first error and build number; do not repeatedly reinstall into the Downloads folder.

## Account support and optional device sharing (3.8.2)

Complete the phone acceptance flow in docs/RELEASE-3.8.2.md. Confirm sharing is optional, the preview sends no new device information, another account cannot read it, withdrawal removes it from future admin reads, and successful admin access records its reason. Confirm the scheduled expiry cleanup is running.

Complete the gift tray, tier reward claim/equip, shared heart counter and two-phone celebration scenarios in docs/RELEASE-3.8.4.md.
