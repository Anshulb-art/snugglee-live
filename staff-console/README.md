# Snugglee staff console

This is a standalone React and TypeScript app. Use a private staging origin and a separate Supabase project matching the [beta migrations](../source/docs/COIN-CRYSTAL-BETA.md).

## Start locally

Use Node 24 and run `npm ci`, `npm test` and `npm run build` from this directory. The build remains in setup mode until configured. Put the following in a local untracked `.env.local` and restart Vite.

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_PUBLIC_VALUE
```

Use the lowercase project URL. Only a publishable key belongs in this browser app. Keep service keys, private signing credentials and the Gemini API key out of Vite and Git. Allow the exact Google OAuth return origin in staging, including the trailing slash. For `npm run dev` the default return address is `http://127.0.0.1:5173/`. Use the existing staff account linked to Google and a separate browser profile for each test role. Session storage is scoped to the current tab. Sign out after use.

## Permissions

| Console role | Source of authority | Tools |
| --- | --- | --- |
| Super Admin | Existing owner or super_admin | All panels, read-only Coin pack mappings and billing state, assign and revoke Store access by public member ID, latest 50 audit records |
| Store & Events Manager | A regular member explicitly assigned by a Super Admin | Filter, pause or activate existing gifts and banners. View the event schedule. |
| Trust & Safety Moderator | Existing admin or moderator | Review up to 100 open cases, with child safety first. Start review, then resolve or dismiss. |

The database checks the authenticated account and its current role on every call. The console sends desired changes with a reason and re-reads the server after each action. Old pages cannot continue editing after revocation. None of the panels allow direct database editing, Coin issuance, arbitrary media upload, hidden listening or payment changes. Case resolution records a review outcome only. Follow the existing safety workflow for evidence handling and enforcement. Existing mobile staff roles are unchanged.

Event listings are read-only because the existing promotion trigger broadcasts member text to all active users. Introduce a content preview and separate approval before adding broadcast controls.

The new log records console actions, owner awards and their reversals, and releases of historic payout reservations. App roles cannot change or erase the history. Database operators still control the database. Establish separate protected exports and retention rules before calling this tamper-proof. Avoid personal details in change reasons.

Before production, review the staff allowlist, require strong authentication, restrict the console origin, test revocation with open browser tabs, and verify that public members, Store staff and Safety staff cannot retrieve data outside their assigned view. No deployment configuration or credentials are included.
