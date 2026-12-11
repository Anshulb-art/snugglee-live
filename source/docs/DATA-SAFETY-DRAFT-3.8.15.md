# Data Safety working sheet — review before submission

This is an evidence-based draft, **not a completed Play Console declaration**. Review actual SDK configuration and the final release bundle. Included SDKs can collect data even if the app does not explicitly send it in application code. Service-provider and user-initiated sharing exceptions have specific definitions; apply Google's definitions rather than marking every transmission as sharing or every provider as exempt automatically.

| Data type to review | Evidence / purpose | Optionality and declaration notes |
|---|---|---|
| Name, email, user identifiers | Google/Supabase authentication; public profile and account ID | Account identity/email required for Google login; public display name editable. Distinguish public profile from private email. |
| Other personal information | Profile bio, country, languages, profile preferences; adult declaration and policy acceptance | Optional profile entries; terms acknowledgement required. Do not claim independently verified age. |
| Photos and videos | Avatars, profile/room covers, Moments and message attachments | User-selected uploads; photo access should be limited to user-selected media. |
| Audio | Agora live voice and any supported audio attachments | Optional voice participation/attachments; live transmission still requires assessment under Google's collection/ephemeral-processing definitions. Do not mark audio uncollected merely because Snugglee does not record rooms. |
| Messages and other UGC | Private conversations, room chat, Moments, comments, support requests, reports | Needed for the feature used; content can be visible to recipients/room participants and authorized safety reviewers. Optional translation/text assistance transmits submitted text to its configured provider. |
| App interactions | Room membership, follows, reactions, gifts, game actions, equipped items, moderation events | App functionality, security and abuse prevention. Check analytics actions/endpoints in the release. |
| Device or other IDs | Installation/device-account association; push token; provider identifiers | Device-account limit and notification delivery. Push permission optional; account-device association required by the current limit. |
| Diagnostics | Errors and service request metadata; optional support device model/OS/app version | Support diagnostics are explicitly opt-in and expire after 30 days; hosting/SDK diagnostic collection needs separate review. |
| Purchase history | Existing wallet/virtual transactions and billing infrastructure | Real-money billing is disabled. Revisit before activating RevenueCat purchases; virtual transaction history still exists. No raw card details should be collected by Snugglee. |
| Approximate location | IP addresses processed by infrastructure; optional chosen country | Do not declare precise GPS collection without evidence. Determine whether providers derive approximate location from IP under their configured settings. |

Observed providers/dependencies: Supabase (authentication/database/storage/realtime/functions), Google OAuth, Agora voice, Expo notifications/push where enabled, RevenueCat purchase SDK (billing disabled), and configured optional translation/text-assistance providers. Read the actual deployed provider configuration; do not assume a provider from a placeholder key name.

Security answers to verify: data is sent over HTTPS/TLS in the inspected application APIs; verify all SDK transports/configuration before attesting encryption in transit. Do not claim end-to-end encryption. Users can request deletion in-app and at https://snuggleeliveapp.com/delete-account. Limited safety/legal/transaction retention is described in the policy.

No advertising or cross-app tracking implementation was identified in the direct app code reviewed for this update. This is not independent certification of every transitive SDK. Inspect the merged manifest, SDK index/privacy documentation and runtime traffic on the final build.

Before submission the operator must confirm collection purposes, required/optional status, deletion/retention and any sharing exceptions for each applicable type. Update the form before enabling purchases, ads, recordings or a new data processor.

Google guide: https://support.google.com/googleplay/android-developer/answer/10787469
