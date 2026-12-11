# Snugglee public room links

The portable handler accepts standard `Request` and returns `Response`. `worker.mjs` is a Cloudflare adapter; deployment is optional until the actual site host is identified. Deploy only the room, room-asset and well-known routes from the supplied config. This module was not deployed to the live domain.

Configuration:

| Name | Purpose |
| --- | --- |
| `SUPABASE_URL` | Actual backend project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Public/publishable key for the strictly public room-preview RPC |
| `ANDROID_SHA256_FINGERPRINTS` | Comma-separated SHA-256 fingerprints of actual app signing certificates, colon-separated hexadecimal |
| `APPLE_TEAM_ID` | Actual 10-character Apple team ID |
| `DOWNLOAD_URL` | Existing HTTPS app download/store page; absent configuration shows an honest unavailable state |
| `LOGO_URL` | Optional HTTPS original Snugglee logo; defaults to included `/room-assets/snugglee.png` |
| `ENABLE_ROOM_OPEN_COUNTS` | Set `true` only when aggregate browser open tracking is enabled |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only secret, needed only for enabled browser-open tracking; never included in HTML |

Public room URLs are `https://snuggleeliveapp.com/room/{numericPublicRoomId}`. Public previews deliberately whitelist room name, image, host display name and live state. Internal UUIDs, email, phone and moderation details are not rendered. Private rooms return generic metadata. HEAD/prefetch requests are excluded from open counts. Pages are not shared-cacheable.

The Android and Apple association endpoints validate their actual configuration and return an explicit error if missing; they do not publish placeholder identities. Serve them on both the root and www domains if both are used by the app configuration. Verify association from signed physical builds.

Installed-app routing and pending-destination persistence through sign-in are implemented in the mobile source. A browser cannot guarantee that arbitrary app-store installation preserves a deep link. This module does not pretend to provide an install-referrer/deferred-link provider. Users can reopen the original stable room URL after installing.

Tests: `node --test tests/room-web-links.test.cjs` from the project root. Credentials, hosting routes, production domain ownership and signed-app behavior still require deployment verification.
