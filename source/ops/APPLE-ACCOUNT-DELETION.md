# Apple account deletion

The iOS app obtains fresh native Apple authorization **without signing into another Supabase account**. It sends only the single-use authorization code and nonce to the authenticated `delete-account` Edge Function. The function fetches the current Supabase user, checks protected platform roles and pending payouts, exchanges the code with Apple, verifies Apple's signed identity against that user's linked Apple subject, revokes Apple authorization, then runs the existing account-erasure process. Failed Apple verification or revocation does not mark the account for deletion or erase data.

The app performs a read-only server readiness check before presenting Apple confirmation. That request deliberately omits the `DELETE` confirmation, so an older server cannot mistake it for an account deletion. Google/phone accounts retain the existing recent-sign-in deletion flow. Apple-linked accounts use fresh Apple authorization as the deletion reauthentication.

## Server-only configuration

Set these **Edge Function secrets**, never `EXPO_PUBLIC_*` variables, app config values, or committed files:

| Secret | Required value |
| --- | --- |
| `APPLE_CLIENT_ID` | Native app identifier `com.snugglee.app`; must match the authorization code's audience and the Apple Sign in capability |
| `APPLE_TEAM_ID` | Your actual 10-character Apple Developer Team ID |
| `APPLE_KEY_ID` | The actual 10-character key ID for the Sign in with Apple signing key |
| `APPLE_PRIVATE_KEY` | The `.p8` PKCS #8 private key, including BEGIN/END lines; actual newlines or escaped `\n` are accepted |

The function generates an ES256 client secret valid for five minutes on each request. The private key, client secret, and Apple refresh/access tokens stay on the server and are never returned or logged. The native authorization code and nonce are held temporarily in client memory and sent over the authenticated HTTPS request; neither is persisted. The request is bound to the original signed-in account, and the server rejects an account change before revocation or erasure. Use a Sign in with Apple key authorized for the app; an App Store Server API/in-app-purchase key is not interchangeable. Rotate/revoke the signing key through Apple's developer account when required.

The normal Supabase Apple provider must separately be enabled for Apple **login**, with `com.snugglee.app` as an accepted Client ID and nonce validation enabled. An enabled login provider does not automatically configure these Edge secrets. The iOS binary needs the Apple sign-in entitlement and correct provisioning.

Deploy `delete-account` together with `_shared/apple-revocation.ts` (`npm:jose@6.2.12`) before distributing the updated iOS app. No Apple account is treated as successfully deleted when these secrets are absent. Server configuration and a physical-iPhone acceptance test remain required; unit tests use generated test keys and simulated Apple responses, not production grants.

## Acceptance and support fallback

On a disposable Apple-linked account, verify: native cancellation retains the account; a different Apple ID is rejected; deletion revokes authorization before erasure; the user returns to signed-out state; the profile and owned media are removed. Verify a normal Google account still deletes without presenting Apple UI. Verify protected owner/super-admin accounts are rejected before contacting Apple.

Apple's account-deletion guidance requires fulfilling a deletion request even when a user cannot supply provider tokens. Automated deletion intentionally stops safely when authorization or signing configuration is unavailable. The existing in-app Support and outside-app deletion route must be staffed for identity-verified manual erasure. Support must explain how the user can [manually revoke Snugglee access in their Apple Account](https://support.apple.com/en-us/102571); never ask for a password, verification code, or signing key. An unavailable automated provider must not indefinitely prevent an eligible account's deletion. Do not claim App Store readiness until this support process and physical-device flow have been verified.

Sources: [Apple token validation](https://developer.apple.com/documentation/signinwithapplerestapi/generate-and-validate-tokens), [Apple token revocation](https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens), [Apple TN3194: account deletions and token revocation](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple), [Supabase Sign in with Apple](https://supabase.com/docs/guides/auth/social-login/auth-apple).
