# Room photo and plus-sign update

Empty microphones now show a plus sign. Actual microphone numbers, join/profile actions, long-press seat controls, locks, requests, invitations, mute states and frame proportions keep their existing behaviour.

The live room header and the Home, Explore and Live room cards share `RoomPhoto`. They display the room's saved `rooms.cover_url`, with the same square crop and category-art fallback for missing or failed images. A replacement photo resets loading/error state so an old image failure cannot hide the new picture. Room discovery now selects and maps `cover_url`; its public/live filters, primary-room preference, one-room-per-host rule and real member counts are preserved.

Hosts can choose the image through the existing room-picture editor. Its helper text now describes where the image appears. The editor retains uploads when a save response or follow-up refresh fails, because the server may already have committed that photo URL. This avoids deleting an image still referenced by the room. No new server function, migration or storage policy is required.

`room-photo-plus-verification.json` records current automated tests, TypeScript and Android/iOS Metro export checks. Earlier verification files and previews retain their historical scopes; the previous chair-icon preview is not a preview of this latest change.

No signed APK/IPA or app update was published. These are source changes awaiting the existing Expo release workflow and actual Android/iPhone acceptance. App identifiers, signing lineage, roles, balances, voice providers and original artwork remain intact.
