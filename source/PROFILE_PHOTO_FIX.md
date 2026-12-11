# Profile photos and icon layout — 3.6.5

This update includes the previous live-room entrance fixes.

## Changes

- The Profile page now renders profile.cover_url. Previously it always rendered the placeholder gradient even when a cover was saved.
- Removed the duplicate owner crown over the avatar's bottom badge. Verification remains visible beside the user ID. The editor's camera button no longer overlaps a verification badge.
- Tapping the profile image or Edit cover opens Edit profile. The settings button follows the top safe-area inset.
- The Live tab icon is 36 points inside a 40-point icon slot. Its negative margin was removed, labels stay below icons, and bottom inset spacing is respected.
- Photo selection and upload errors are caught, with a visible uploading state. Save/photo buttons are disabled during upload; cancellation and errors release the lock.
- Uploads read the picker's base64 bytes into an ArrayBuffer instead of fetching an Android file URI. Actual JPEG/PNG/WebP signatures determine the content type. Avatar and cover limits remain 5 MB and 8 MB as specified by the existing buckets.
- Each upload uses a fresh path inside the signed-in user's folder with upsert disabled, avoiding stale file caches and overwrite conflicts. No storage policy or database schema was changed.
- Upload completion says to tap Save. Save writes the photo URLs with the rest of the profile and requires the updated row to be returned, rather than treating a zero-row update as success.

## Use

1. Stop the old Expo server with Ctrl+C, extract this ZIP into a new folder, and run START-SNUGGLEE.cmd. Preserve local environment settings you added to the previous project.
2. Open Profile > Edit profile.
3. Tap the photo camera or Change cover, select an image, and wait for "Photo ready".
4. Tap Save. The avatar and cover should then display on Profile.

The cover fills the banner with center cropping. Avatar selection uses a square crop. If upload reports a bucket/policy error, capture its exact message: the existing avatars/covers setup must be verified on the real backend. This patch does not relax permissions or claim to fix an unobserved backend configuration error. Selecting media then leaving without saving can leave an unused uploaded object; existing files are not deleted automatically.

## Verification

All 24 checks pass with Node 24+: `node --test tests/*.test.cjs`. New tests verify binary round-trips, detected MIME types, invalid/oversized inputs, actual upload-handler behavior with mocked picker/storage, cancellation/error cleanup, save gating and source-level layout guards. Previous entrance tests also pass.

Full Expo build, physical-device layout, and live authenticated storage/profile writes were not tested here. No new native dependencies were added.

References used for the upload approach: [Expo ImagePicker](https://docs.expo.dev/versions/latest/sdk/imagepicker/) and [Supabase React Native uploads](https://supabase.com/blog/react-native-storage).
