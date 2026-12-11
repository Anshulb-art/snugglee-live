# Room, profile and game quality fixes

This update addresses the reported phone screenshots in the existing Snugglee 3.9.6 app. It preserves app identity, signing lineage, roles, balances and item IDs. The app still uses Agora by default; the earlier LiveKit pilot remains gated.

| Reported issue | Change |
| --- | --- |
| Old chats remain | The active live-room chat reads messages from the current server-recorded visit. Explicit leave/rejoin or account changes clear local transcripts and drafts. Minimizing preserves the current visit. Database history is retained. |
| Messages appear late | Successful sends refresh immediately; realtime changes during an existing fetch queue a follow-up. Late responses cannot repopulate a previous room/account. |
| Room contents shift left | Incomplete microphone rows center. Avatar sizes fit narrower widths, and chat can shrink when the keyboard opens. |
| Entrance missing or oversized | Delayed join events are accepted; effects render over the measured stage. Artwork fits both width and height with its actual atlas-cell aspect ratio. Motion stays bounded. |
| Odd entrance decoration below the art | Removed the extra generated double oval. |
| Frames and photos squeezed | Circular frame/portrait dimensions share one size contract. Preview artwork preserves source aspect ratio, and Amethyst resolves its own palette. |
| Visitors do not work | Visit recording now executes and is awaited. Counts refresh afterward; failed visits can retry. Repeated refreshes share pending work instead of double recording. Visitor lists reset pagination and ignore stale account/list responses. Entitlement and privacy checks remain on the server. |
| Profile collections fail | Added the missing authenticated showcase RPC. Independent sections no longer hold the entire profile behind a slow or failed collection. |
| Weak or absent game music | Included 27 original stereo AAC music loops. Music stays opt-in, remembers each game, ducks under voice and pauses outside the active game. Decoder failures offer retry. |
| Artificial-looking game and Moments icons | Replaced raster game covers with 25 consistent vector board illustrations; Moments and room activities use clearer feature icons. |
| Fourth account still receives an ID | Added atomic device admission before profile/wallet/public-ID creation, reordered the app gates, and cleared account-specific state on identity changes. Activation waits for the updated client, as explained below. |

## Backend deployment

The following migrations were applied to `fzpokiuqrnqqlrgryfat` and local filenames match the recorded versions:

- `20261017215922_profile_showcase_and_visitor_consistency.sql`: adds private/public `public_profile_showcase(uuid)`. The public function is a security-invoker wrapper; anonymous execution is denied. Blocked/restricted profiles, expired inventory and inactive catalog entries are filtered. Existing visitor functions were preserved.
- `20261017220134_device_admission_before_profile.sql`: installs private provisioning and device-claim logic with a rollout switch. **`defer_profiles` remains false in production.** Existing installed clients therefore keep their current signup behavior until the updated app is distributed.

Do not replay the app's historical migrations against production. These two migrations are already recorded. The update contains their source for review and other environments.

After distributing the client that checks the device before the policy/profile screens, test first, second, third and fourth accounts on one phone; returning accounts; retry after a connection loss; switching accounts; and a second phone. Then enable deferred profile creation from the trusted database administration context:

```sql
update private.member_registration_policy
set defer_profiles = true
where singleton;
```

That activation was not performed here because the updated phone client is not yet built and installed. With the switch enabled, a normal rejected fourth claim does not touch the public-ID sequence, profile, wallet or related rows. A Google/Apple authentication identity can exist while app registration is blocked; it receives no new Snugglee public ID. Existing IDs are preserved, including IDs allocated before this rollout. PostgreSQL sequences can still have gaps after other failed transactions. The stock client's hashed installation identity is not hardware attestation.

## Verification and remaining build inputs

- Client and server type checks passed.
- Full regression: **477 tests, 475 passed, one failed, one skipped**. The failure is the existing entrance-atlas availability check. The skipped check needs real multi-connection PostgreSQL for a concurrency test.
- The two new database migrations were retested after their filenames were aligned with production history.
- All 27 music files completely decode, match their manifest hashes and have measured signal levels. Validation also runs after the test suite to detect accidental asset changes.
- `game-artwork-preview.png` and `cosmetic-geometry-qa.png` were rendered and visually inspected. The latter uses actual shared vector frame code and labeled entrance bounds; it is not a phone screenshot or a reconstruction of absent entrance images.
- Backend verification checked deployed function definitions, invoker/definer placement, anonymous denial, helper permissions, policy RLS and the disabled rollout flag.

The original binary entrance atlases, frame sheets, logo and several app images remain absent from the recovered text handover. One original adaptive icon was recovered from a truncated archive and verified against its original SHA-256 and ZIP CRC. `missing-original-assets.json` lists the remaining original files and the 30 still referenced by source/app configuration. Some missing old game covers are no longer used because the app now draws those illustrations.

Restore original referenced assets before packaging the phone app. Do not substitute placeholders and mark premium artwork as verified. A signed installed build must still be checked for animation quality, actual audio, Bluetooth/routing, keyboard behavior, weak-network chat/visitors, and registration rollout. No signed APK/IPA or physical-device acceptance is claimed by this source update.

Existing Supabase advisories were reviewed; this change added no new warning category. The private rollout table intentionally has RLS and no client policy. Existing notices for [authenticated security-definer functions](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) and [leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) remain separate configuration review items. The app's existing guarded functions were not broadly rewritten as part of these UI fixes.
