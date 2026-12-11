# Snugglee 3.8.12

The reference room layout is adapted to the existing Snugglee app. No Viya branding or assets were introduced.

## Room

- Separate centered host with direct, clearly labelled mic on/off control.
- Eight default guest mic seats, independent numbering, role badges, speaking indicators and equipped frames. Larger guest grids scroll inside the stage area.
- Stable backdrop and entrance overlay. Chat scrolls independently. The mic stage folds while typing so the composer remains accessible.
- Profile actions include mic mute/release, seat management, timed kick and host-only admin assignment/removal. Personal block/report stays in the three-dot menu.
- Server-created arrival/admin notices in chat. The server retains only 100 recent notices per room and sends up to 60 in a snapshot.
- Room gifts are calculated from recorded gift receipts using an incremental counter. Your coins remain a separate wallet balance; hearts stay free.
- 30-day timed moderation in addition to existing shorter timers.

## Microphone repair

The room-wide mute gate previously also blocked the creator's microphone. It now restricts guests while the host keeps self-mute control. Other personal/admin restrictions remain enforced. Mic actions call the authenticated database transaction directly, removing an unnecessary Edge Function dependency. After an action, token privileges are refreshed after any older request completes. Unmute uses the newly authorized role instead of a stale React callback role. Microphone permission is rechecked before capture starts.

## Accounts

All login entry routes show Google sign-in. The login layout is more compact and displays the source version plus the native build number. Settings includes Switch Google account. The app does not automatically merge existing phone and Google accounts.

A server-locked device registration transaction permits three different accounts per pseudonymous device hash. Repeated registration of an existing account is allowed. The app gates signed-in navigation on the result and blocks stale results from a previously selected user. A failed network check shows retry, not admission. Account restriction/support/deletion screens remain reachable. Raw Android app-scoped ID / iOS vendor ID is hashed before transmission; no advertising ID or location is collected. Policy text explains this processing.

This is not device attestation: OS resets, separate OS profiles and modified clients can evade an app-supplied identifier. Existing old clients do not implement the new navigation gate. App-store integrity checks and a minimum-client policy would be separate work if hard anti-abuse enforcement is required.

## Preserved

Existing Snugglee icon assets, VIP/Aristocracy collections, wallet flows, automatic entrance animations, app ID `com.snugglee.app`, Expo project and remote signing configuration. No SMS credentials, OAuth client secret or private signing material is embedded by this change.
