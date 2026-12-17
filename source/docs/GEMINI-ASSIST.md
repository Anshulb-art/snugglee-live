# Message Assist

Open the sparkle in a connected direct chat. **Rewrite** edits the current unsent draft. **Reply** turns your own short notes into an editable reply. Each Gemini action asks for permission once, displays the selected tone and text, and requires a separate tap to place a result in the composer. The sender still reviews and sends it. **Highlights** extracts recent questions and plans on the device. **Basic tools** tidies spacing or suggests a simple reply locally.

## Before enabling Gemini

1. Confirm this is an adult-only service in [supported regions](https://ai.google.dev/gemini-api/docs/available-regions). Google's [Gemini API terms](https://ai.google.dev/gemini-api/terms) restrict clients directed at or likely to be accessed by people under 18. The existing account age confirmation is self-declared. Confirm audience controls and regional availability separately. Leave Gemini disabled wherever eligibility is uncertain.
2. Use a paid Google project with active billing, especially for users in the EEA, UK and Switzerland. Restrict its API key, set quotas and cost alerts, review data processing and safety retention, and update the privacy notice and store disclosures before rollout. The enable switch records an operator decision. It cannot verify billing, age assurance or location.
3. Deploy the updated Supabase `assist-message` function **before** the matching app. Keep the existing authenticated user check, account age table, conversation membership policies and `reserve_provider_usage` RPC. Legacy requests omit consent and are rejected. The new app omits the old `mode` field so the previous server also rejects its requests.
4. Configure `GEMINI_API_KEY` in Supabase Edge Function secrets. Set `GEMINI_PAID_ASSIST_ENABLED=true` only after checks pass. The optional `GEMINI_ASSIST_MODEL` defaults to [gemini-3.1-flash-lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite). Earlier OpenAI Assist settings are unused. Keep keys out of Expo variables, client bundles, source control and logs.
5. Test on a private staging project with fictitious text and two adult test accounts. Check both platforms, small screens and keyboards, screen readers, switching chats, declining Gemini, provider failure, and quota exhaustion. Set `GEMINI_PAID_ASSIST_ENABLED=false` to stop forwarding new requests to Google.

## Data flow and limits

A deliberate tap uploads up to 1,500 characters of user-supplied text, tone, task, consent version and conversation ID to Supabase. Users should leave out sensitive details and other people’s messages. The server verifies the signed-in active account, self-declared adult status, membership and daily quota. Only selected text, task instructions and tone go to [Google generateContent](https://ai.google.dev/api/generate-content). The function reads no message history and writes no drafts. Closing the sheet discards results but cannot recall a submitted request.

The existing database allows 50 reservations per account per database day, including failed provider attempts. With Gemini disabled, a Gemini tap still reaches Supabase, which returns a basic-mode response without spending quota. Choosing **Basic tools** directly keeps the action on the device. Provider timeouts and temporary failures also offer a labeled local result. A blocked or incomplete generation shows an error. Translation is a separate existing service.

## Local verification

Run `node --test tests/message-assist.test.cjs`, `npm run typecheck` and `deno check --node-modules-dir=manual supabase/functions/assist-message/index.ts`. Tests use simulated storage, mocked HTTP and React Native components. Live model output, latency and physical device behavior still need staging verification.
