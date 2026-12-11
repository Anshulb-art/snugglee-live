# Snugglee production architecture

## Mobile
- Expo / React Native + TypeScript.
- Native development builds for RTC, billing, push notifications and advanced animation runtimes.
- Screen state remains separate from realtime room state.

## Backend
- Supabase Auth + Postgres + Realtime + Storage.
- Edge/server functions for privileged actions, receipts, wallet ledger, RTC tokens and moderation.
- Row Level Security on every user-facing table.

## Voice
Production adapter: Agora RTC.
- Server-generated RTC tokens.
- Host/speaker/audience roles.
- Active-speaker indication.
- Echo cancellation, noise suppression and gain control via native RTC SDK.
- Bluetooth/headset routing, reconnect handling and foreground/background recovery.
- Server is source of truth for seat permission and moderation; RTC role follows server state.

## Premium effects
Do not bundle competitor assets. Snugglee effects are original assets delivered by CDN/storage.
Recommended pipeline:
- Lottie/Rive for UI/entrance/avatar effects.
- MP4/WebM/native animation layer for very large full-screen gift effects where needed.
- Versioned manifest from backend: sku, asset URL, checksum, minimum app version, duration and fallback thumbnail.
- Local cache with size cap so room entry does not download large effects repeatedly.

## Economy
- Paid coins and free/earned currency are separate.
- Every balance change has an immutable ledger row.
- Store receipts are verified server-side before minting coins.
- Owner has `unlimited_system_spend=true`; owner gifts charge zero monetary value and are non-withdrawable.
- Never model infinity as a huge integer.

## Owner protection
One owner account is assigned server-side. Client UI never decides whether a user is owner.
Protected behavior:
- Normal user/host cannot block owner.
- Room host cannot kick/ban/server-mute owner.
- Owner may enter all rooms and optionally enter invisibly.
- Owner actions still create immutable audit entries.
- Require MFA/passkey + device/session controls for owner access.

## Games
Games are synchronized room modules. Voice stays connected while game state is handled via authoritative server events.
Initial modules: Truth or Dare, Quick Quiz, Draw & Guess. Larger games are separate feature modules after core stability.
