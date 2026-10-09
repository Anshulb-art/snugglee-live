# Snugglee configuration and account continuity

## Client-public settings
The primary app reads these public configuration names:
EXPO_PUBLIC_SUPABASE_URL
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
EXPO_PUBLIC_AGORA_APP_ID
EXPO_PUBLIC_EAS_PROJECT_ID
EXPO_PUBLIC_REVENUECAT_ANDROID_KEY
EXPO_PUBLIC_REVENUECAT_IOS_KEY

An example is in source/.env.example. Use the existing project's public settings. Preserve com.snugglee.app, the existing Expo/EAS project, OAuth registrations, update channels and signing key. Configuration and app identity are also recorded in app.json, app.config.js and eas.json.

## Server-only settings
Read each actual function before configuring it. Names used in the source/deployed bundles include:
SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
AGORA_APP_ID, AGORA_APP_CERTIFICATE, AGORA_COHOST_AUTH_ENABLED
AGORA_CUSTOMER_ID, AGORA_CUSTOMER_SECRET, ROOM_AUDIO_WORKER_SECRET
REVENUECAT_SECRET_API_KEY, REVENUECAT_WEBHOOK_AUTH
APPLE_CLIENT_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY, APPLE_TEAM_ID
EXPO_ACCESS_TOKEN, WORKER_AUTH
DEEPL_API_KEY, TRANSLATION_API_URL, TRANSLATION_API_KEY
OPENAI_API_KEY, OPENAI_ASSIST_MODEL

These names are a configuration inventory, not a claim that every optional provider is enabled. Actual secret values were not exported. Keep them in the existing server environments.

## Flutter
Use source/flutter/config/public.example.json and the Flutter README. The development identifier is com.snugglee.app.flutterdev; production retains com.snugglee.app. Existing users sign in to the same backend again; the Expo local session store is not migrated.

## Not transferred by copying source
Expo/Apple/Google signing sessions, keystores, provider account ownership, live user data and storage objects remain in their existing accounts. A code handover does not replace those services.
