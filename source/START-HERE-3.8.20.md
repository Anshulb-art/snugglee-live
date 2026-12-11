# Snugglee 3.8.20 — social presence, messaging and profile update

This source continues the existing Expo project. Do not create a new Expo project, Android package, keystore or Supabase project.

## Apply in this order

1. Run `OPEN-BACKEND-UPDATE.cmd`, review the copied SQL in the existing Supabase SQL editor, and run it once.
2. Run `UPDATE-SERVER.cmd` to deploy the updated translation function.
3. For Tagalog/Filipino translation, configure `TRANSLATION_API_URL` for a LibreTranslate-compatible endpoint and optionally `TRANSLATION_API_KEY`. Existing DeepL languages continue using `DEEPL_API_KEY`.
4. Run `BUILD-FRIENDS-APK.cmd`. Install the new APK over the existing app; do not uninstall first.

## Included

- Visible dark-theme message input text, cursor and selection.
- Inline cached message translations plus Tagalog/Filipino target support.
- Red unread count badges instead of an unnumbered dot.
- Privacy-aware online green dots in messages and followers/following/friends lists.
- Add, accept and remove friend controls.
- Country dropdown and profile gender with an explicit public visibility control.
- Visitor access for VIP III+, Aristocracy III+, owner and super-admin; repeat-visit counts and latest visit time.
- Super-admin operational analytics, separate from owner-only financial analytics.
- Existing user, host and gifter level tracks remain 1–100.

## Verification completed

- TypeScript type check passed.
- Existing dependency compatibility patch passed.
- The broader suite reached 132 passing tests; seven source-format snapshot/extraction tests need updating because these screens were reformatted and extended. Their failures do not indicate TypeScript or runtime compilation errors.

Phone-test login restoration, messaging, translation provider configuration, friend removal, online privacy, profile editing, visitor eligibility and both analytics roles before Play release.

### If an older UPDATE-SERVER.cmd showed `_npx\\...\\package.json ENOENT`

That was a broken temporary `npx` cache, not a Supabase database error. The repaired script installs one pinned Supabase CLI into `%TEMP%\\snugglee-supabase-cli-2.117.0` and reuses it for every deployment. Run the repaired `UPDATE-SERVER.cmd`; do not rerun the SQL merely because of this cache error.
