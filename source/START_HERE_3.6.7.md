# Snugglee 3.6.7

Stop the old Metro server with Ctrl+C. Extract this ZIP to a new folder and double-click START-SNUGGLEE.cmd. Connect your development client to the new server. Confirm **Snugglee · 3.6.7** at the bottom of Profile.

## Photos
The phone now opens the newly uploaded public URL through Image.getSize before changing your profile. If it cannot decode that image within 15 seconds, it reports an error and keeps the previous saved photo URL. An already-broken saved URL needs to be replaced by selecting the picture again. Profile images have explicit dimensions and a fallback; covers display a message when loading fails. A failed account refresh preserves the current user's profile instead of blanking it out.

## Entrances
Automatic entrance playback remains enabled for hosts and visitors on room entry. The atlas now starts with nonzero image dimensions, uses Android scale resizing, and the room overlay has explicit elevation. Image-load errors and a ten-second loading timeout are reported instead of silently disappearing.

In your live room, tap **Replay my entrance**. It uses the same equipped effect and existing tier fallback as automatic playback. It does not grant ownership or change purchasing/equip logic. If a message appears, send its exact text. If the entrance name appears but the artwork is missing, send a screenshot showing that distinction.

## Verification limits
29 local regression tests passed, including a failed image-download check that must not reach the profile update. These tests use mocks, and do not verify Android rendering or your signed-in storage permissions. The configured backend did not expose your profile to an anonymous read, so the saved photo objects could not be inspected directly. No remote database or storage changes were made.

These are targeted rendering fixes and diagnostic improvements. The device-specific cause is not yet confirmed. No new native dependency was added.

Reference checked: https://reactnative.dev/docs/image (network-image dimensions, getSize, onError, Android resizeMethod).
This guide supersedes earlier release notes where behavior differs.
