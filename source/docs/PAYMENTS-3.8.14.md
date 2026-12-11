# Free app, optional digital purchases

Current state: the client includes RevenueCat store product lookup, purchase and restore flows. The backend includes authenticated billing status, server-side receipt/entitlement synchronization, an authenticated webhook, idempotent wallet crediting and refund handling. Billing and payouts remain disabled in the live project.

Do not enable billing only to make the purchase button appear. A missing product or signing/store mismatch can make payment fail even when a button is visible. A standalone friends APK is for functional testing; validate store purchases with a build distributed through the configured store test track.

Activation inputs still required:

1. An Android app/store merchant setup for `com.snugglee.app`, and the corresponding Apple setup for iOS distribution.
2. Store-approved product IDs and actual prices for the intended coin packs and memberships. Match these IDs to the server's product mappings. No prices or merchant accounts have been invented in this update.
3. RevenueCat apps linked to the store accounts; public SDK keys `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` and `EXPO_PUBLIC_REVENUECAT_IOS_KEY` in the EAS build environment. Public SDK keys belong in the client; private API/webhook credentials do not.
4. Backend secret configuration for `REVENUECAT_SECRET_API_KEY` and `REVENUECAT_WEBHOOK_AUTH`, and an authenticated RevenueCat webhook pointing to the deployed billing webhook.
5. Sandbox tests: successful purchase, cancellation, duplicate webhook delivery, restore to the intended account, renewal/expiry and refund. Verify balances only change through the server ledger.
6. Enable billing only after those checks. Payouts require separate commercial terms and activation. Super admins cannot approve, reject or mark payouts paid.

Reference setup and existing flows: `docs/RELEASE-3.7.0.md`, `src/services/billing.ts`, `supabase/functions/billing-status`, `supabase/functions/billing-webhook` and `supabase/functions/_shared/billing.ts`.
