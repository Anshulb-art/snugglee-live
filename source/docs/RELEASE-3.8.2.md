# Snugglee 3.8.2 — account support and optional device sharing

This adds a limited account support view. It does not collect signup passwords, expose login codes, add a private-chat browser, track IP addresses, capture faces, or collect stable device identifiers. Registration currently uses phone OTP. Uploaded profile/cover photos are displayed as supplied by the user; there is no face recognition or camera capture in this feature.

## Where to find it

- Admin → Accounts → find an exact public ID or username → Account support details. You can also open it from an existing support request. Supply a specific support/safety reason to load details.
- Users: Settings → Contact support → Optional device details. Send a support request, preview the model, OS and app version, turn on the optional consent switch, then press Share. Opening the screen or preview does not send new device information.
- The same panel shows currently shared details and lets the user remove them. Sharing is never required for signup or sending a support ticket. Suspended users can still remove details through Support.
- Privacy information and the registration screen explain support access. The feature notice remains visible even when the full privacy policy is loaded from the server.

## Data boundaries

The detail API returns only public ID, username, display name, user-uploaded avatar/cover URLs, profile creation date, role, verification, onboarding completion, account status, and unexpired device details voluntarily shared for support. The registration date displayed is the profile's server-created timestamp. It does not query auth.users or private messages. There is no bulk export or new all-user tracking feed.

Device data consists of platform, model, OS version, app version, notice version, server sharing time and expiry. Model/version values are self-reported troubleshooting information, not proof of device identity, user identity or consent from a separate attestation service. Unknown fields, caller-supplied user IDs and timestamps are rejected. The server requires explicit acceptance of support-device-v1 and an open support request. The primary key allows only one current record per account.

Authenticated users can read/delete only their own diagnostics; they cannot directly insert/update the table. Support detail reads require an active owner, super_admin or admin role checked in the database, a 10–500 character reason and a 30 successful reads/minute limit. Sharing is limited to five successful requests/minute. Each successful support detail read records actor, target, time, reason and whether device details were present. Device values and profile photos are not copied into the audit log. Audit access remains governed by the existing admin policy. Reasons should identify the case, not contain private messages, passwords or identity documents.

Access expires after 30 days, enforced in both the RPC and the table's row policy. Remove deletes the current record immediately. Account deletion cascades to the diagnostic row. The presence worker now also runs the expiry cleanup; expired rows remain inaccessible even when a worker is delayed. Physical deletion requires that worker to be deployed and scheduled. Existing infrastructure log, backup and audit retention must be addressed separately in the operator's policy; this feature does not change those systems.

## Deployment order

The connected backend is read-only. This source package has not applied migrations or deployed the worker. Use a staging backup and an authorized database connection; do not replay the historical 0001–0020 migrations.

Apply only migrations not yet applied, in this order:

1. supabase/migrations/20260914123515_launch_candidate.sql
2. supabase/migrations/20260914195626_room_access_presence_quotes.sql
3. supabase/migrations/20260914201115_event_editor_reminders.sql
4. supabase/migrations/20260914213519_account_support_privacy.sql

Deploy the updated presence-worker after the fourth migration. For a first deployment, follow docs/RELEASE-3.8.0.md for all 14 functions and provider configuration. Continue authenticated POST calls to presence-worker about once per minute, using WORKER_AUTH, and monitor failures. Run ops/check-release.sql to inspect grants and required functions without reading user data. Before enabling sharing publicly, verify cleanup executes successfully and finalise the privacy policy, service-provider disclosures and operational retention rules.

No new native dependencies were added in 3.8.2. The existing ExpoCrypto startup issue still requires building/installing the correct native client; see FIX-EXPOCRYPTO.md. Source changes do not rebuild an APK automatically. Existing photo, entrance, purchase, VIP and equip implementations are retained.

## Phone acceptance

1. An ordinary account opens Support: device sharing starts off, and opening the screen sends no new device metadata.
2. Send a support request, preview the exact fields, accept the optional notice and share. Leave/reopen the screen; the same sharing time/details should appear.
3. As an authorized admin, find that public ID, enter a case reason, and open details. Check signup/profile fields, image display, shared device values and the audit entry.
4. Remove details as the user, then reopen the admin support view. Device details must be absent. Repeat with two different signed-in accounts to confirm isolation.
5. Confirm users can decline sharing and still register, send tickets, use rooms and message normally. Confirm a regular user cannot call the detail API.

This is not an account-data export implementation or a complete legal-policy review. Launch gates in docs/RELEASE-3.8.0.md and real-device checks remain open.
