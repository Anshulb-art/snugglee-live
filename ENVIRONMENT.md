# Snugglee Live runtime configuration

Public mobile configuration belongs in source/.env locally or the selected EAS environment: EXPO_PUBLIC_SUPABASE_URL (https://fzpokiuqrnqqlrgryfat.supabase.co), EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, EXPO_PUBLIC_AGORA_APP_ID and EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID. The latter must be the complete Google Web OAuth client ID. EXPO_PUBLIC_EAS_PROJECT_ID is optional because app.json preserves 2ae6dba3-70fc-46b1-af67-de0ad6d71d82. RevenueCat public SDK settings are EXPO_PUBLIC_REVENUECAT_ANDROID_KEY and EXPO_PUBLIC_REVENUECAT_IOS_KEY. The recovered source/.env.example lists these without secret values.

Supabase functions use server-only SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and product secrets including AGORA_APP_ID/AGORA_APP_CERTIFICATE, REVENUECAT_SECRET_API_KEY/REVENUECAT_WEBHOOK_AUTH, OPENAI_API_KEY, translation and room-audio worker settings. Keep these in Supabase/worker secrets, never EXPO_PUBLIC_* or mobile extra configuration. Apple revocation and Agora administrative settings are feature-specific; inspect the matching function/ops notes before configuring them.

Signing/build settings include APPLE_TEAM_ID and ANDROID_GOOGLE_SERVICES_JSON when applicable. Signing files, provider credentials and EXPO_ACCESS_TOKEN are intentionally not included. Preserve the existing app.json, app.config.js, eas.json, native plugins, Supabase config.toml, function lockfile and ops scripts.

The audit installed locked dependencies, ran the existing decoder adapter, typechecked the app, checked 19 local function entry points with Deno 2.9.6 and exported Android JavaScript. These checks do not submit or deploy a native application. See COMPLETION-VERIFICATION.json for test results and exact source limits.
