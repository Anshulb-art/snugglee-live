# Verification — 3.8.10

- npm test: 109 tests passed, 0 failed. Includes Google PKCE callback origin/state/expiry checks, duplicate callback handling, cancellation/retry, and zero SMS requests for all configured phone providers in this release.
- npm run typecheck: passed.
- Android Expo export: Hermes bundle generated with 36 bundled assets; no native APK was built here.
- Public website: five HTML pages checked for H1, local references and assets; policy JSON identical to the in-app copy. Static deployment succeeded.
- Production Supabase: incremental migration accepted; memberships, voice state and account controls verified; 14 deployed Edge Functions report ACTIVE.
- Database jobs: snugglee-presence, snugglee-event-reminders and snugglee-support-expiry each recorded a successful run.
- Policy records: terms and privacy version 2026-09-15 active in production.
- Security advisor: no ERROR findings. Eight INFO notices are intentionally closed RLS tables for server-only operations. Existing password-compromise protection remains disabled (WARN); this release exposes Google login, not password signup. See https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection.

Limits: no signed APK, physical Android/iOS acceptance, completed Google login, Agora co-host setting verification, DNS activation or external push/AI provider activation. Those are not implied by passing source tests or successful server deployment.
