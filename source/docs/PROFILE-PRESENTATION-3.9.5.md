# Public profile presentation

The other-member profile now uses slate surfaces, ivory text, champagne details and restrained teal actions. The cover, portrait, identity, presence, small level badges and social statistics form one coherent header. Top supporters and recent gifts each have usable full-width space. Badge, frame and entrance collections use horizontal virtualized lists; tapping an item opens its actual artwork or entrance preview. The fixed Message/Follow bar and the profile action sheet respect top and bottom safe areas on Android and iOS.

Shared components in `src/components/ProfilePresentation.tsx` provide the palette, section, statistics, collection, gift wall, supporter rail and bottom sheet for both public and self profiles. `ProfileCover` provides an opt-in premium palette and image scrim while preserving its previous default for other routes.

## Existing services retained

- Identity, social counts and levels come from the existing profile tables/views.
- Presence comes from `visible_user_presence` through `useOnlineUsers`; hidden presence is not queried through an unrestricted alternative.
- Visible gender honors `show_gender` and suppresses the prefer-not-to-say value.
- VIP and aristocracy use membership records; expired VIP status is omitted.
- Gift cards show the existing most recent receipt window, explicitly labeled as recent. The header count comes from social statistics. Cards are not presented as lifetime per-item totals.
- Top gifters use `gift_supporter_totals`; tapping a supporter opens that exact profile.
- The existing public showcase RPC supplies owned badges and currently eligible cosmetics.
- Recent public Moments are read through the existing table permissions, with signed URLs from `moment-media`. Failed or restricted media is not replaced with fabricated content.
- Opening a profile retains the existing visit-recording RPC. Other-member visitor identities remain private; their public visitor count is visible. An own-profile visitor action opens the existing visitor list.
- Message uses `get_or_create_direct_conversation`. Follow and friendship flows retain the existing backend requests and error handling. Removing a friend requires confirmation. Block/report opens the existing safety flow.

No schema changes or additional access privileges are required by this presentation update.

## Verification

`tests/member-profile-interaction.test.cjs` checks hidden gender, visible presence/counts, supporter navigation, actual gift detail, removal confirmation and exact direct-conversation routing. These two tests and the six startup/recovery tests pass.

The actual React Native profile and shared components were rendered through React Native Web at 390 and 320 CSS pixels in an isolated development fixture. Profile overflow, action sheet, gift detail and motorcycle preview were exercised in Chromium. The fixture supplies representative development data and stubs authentication/network; it does not assert a live-server transaction or native iOS/Android media playback. Screenshots and results are under `docs/previews/3.9.5/member-*`.
