# Verification — 3.8.14

## Verified

- TypeScript check passed after the UI and security changes.
- 30 targeted tests passed across database moderation/staff, game/billing, social snapshots, release actions, room controls, profile actions, microphone controls and Google PKCE handling.
- Final rerun: 15 tests passed after the visibility guards and keyboard-stage assertions were added. These include two owner-managed positions, revocation, direct-role-write protection, protected staff, payout authorization, invisible presence, chat/mic restrictions, room editing and protected room creators.
- A royal frame was rendered from the new vector component and visually inspected. This is not a full on-device screen test.
- Google live preflight: provider enabled; authorization returned HTTP 302 to accounts.google.com; redirect URI matched the existing project's `/auth/v1/callback`; requested basic email/profile access.
- The staff/room migration was applied to the existing backend. Readback confirmed exactly two unassigned staff positions, one owner account, no direct authenticated seat-update privilege, no anonymous staff-RPC privilege, and the invisible presence policy installed.
- Billing remains disabled. No charge, payout or store transaction was initiated.

## Security limits and advisory results

The mobile client cannot conceal all shipped assets or compiled code from device owners. Privileged role checks, financial authorization and sensitive data remain server-side. The release ZIP is for the developer; distribute only the built APK to users. Server functions/migrations and private files are excluded from the EAS application archive.

The database advisor reported informational RLS-without-policy findings for intentionally inaccessible server tables, plus an existing disabled leaked-password-protection warning. This release uses Google sign-in. If password authentication is enabled later, review [Supabase's password protection settings](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Server-only tables intentionally deny client access; see [RLS advisor explanation](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).

## Not verified here

No new signed APK, real-phone microphone interaction, Google account consent/callback completion, Google review approval, store payment, production load test, or 24/7 reliability claim. These need the built APK, real accounts/devices and external store setup. App identity and the existing Expo project/signing configuration are preserved.
