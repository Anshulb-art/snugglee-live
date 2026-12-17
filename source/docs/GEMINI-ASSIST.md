# Message Assist

Open Assist in a connected direct chat. **Reply** turns your notes into a suggested text. **Rewrite** edits your own unsent draft. **Summarize** shows selected recent lines on the device and offers a private recap from Gemini after both people agree. Suggestions are never sent automatically. Review them, use the draft button and send from the normal composer. A recap has no send button.

## How conversation context works

- Local tools tidy a draft, offer a simple reply or extract recent questions and plans. These tools run on the phone without invoking the AI provider.
- For a notes-only reply or a rewrite, one deliberate tap shares your own text and tone with Google Gemini. The server rejects client-supplied chat history.
- For a contextual reply or written recap, each person opens **Review chat for Gemini** in the same conversation. They can inspect the most recent 12 text messages, up to 400 characters per message. The review uses Supabase and makes no Google request. Photos, videos, voice notes, deleted messages and account IDs are excluded.
- Both adults must approve the same preview. Approval permits either person to use those exact excerpts for replies and summaries for at most 10 minutes. **Check permission** refreshes the other participant’s status. **Withdraw permission** ends future requests for the approved preview. Approval is separate from the button that sends one request to Gemini.
- The server reconstructs the approved selection for every request and compares its digest against both permissions. It checks friendship, chat access, membership, block state and adult confirmations. A changed selection requires new approvals. Grants retain a conversation ID, member ID, SHA-256 digest and expiry, with one row per member and conversation. An expired row grants no access. Future approvals replace it. Review deletion and retention policies before release.
- The model receives only approved text with relative speaker labels and any chosen writing instructions. The user may still include names or private details in the texts. Review the preview before granting permission. Withdrawal cannot recall a request already sent to Google.
- The default model is [Gemini 3.8 Flash](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash), with low thinking for short responses and medium for summaries. The prompt asks for short conversational phrasing, matching language and script including Hinglish, preserving uncertainty, avoiding fabricated plans or feelings, and distinguishing suggestions from decisions. The output can still contain mistakes.

## Staging and configuration

1. Confirm this is an eligible adult-only service in [supported regions](https://ai.google.dev/gemini-api/docs/available-regions). Google's [Gemini API terms](https://ai.google.dev/gemini-api/terms) restrict clients directed at or likely to be accessed by minors. A self-declared age field alone cannot establish audience eligibility.
2. Use a paid Google project with active billing, especially for users in the EEA, UK and Switzerland. Restrict its API key, set quotas and cost alerts and review processing, safety retention, the privacy notice and consent copy.
3. Apply the incremental `20261217150144_message_assist_permissions.sql` migration on the matching staging schema. It requires the existing age confirmation and DM access functions. Keep the private schema unexposed. Review policies and confirm unprivileged roles have no table access.
4. Deploy the updated Supabase `assist-message` function before the matching mobile client. Keep paid access disabled until staging checks pass. Never place a Gemini key in an Expo bundle, Vite environment, log or source file. Configure `GEMINI_API_KEY` as a Supabase secret. Update any earlier model override to `GEMINI_ASSIST_MODEL=gemini-3.8-flash` or remove it to use the default. Set `GEMINI_PAID_ASSIST_ENABLED=true` only after review.
5. The existing quota allows 50 reservations per account per database day, including failed provider attempts. With Gemini off, an explicit Gemini tap still reaches Supabase, which returns a labeled local fallback without reserving quota. Provider timeouts offer local assistance. A blocked or incomplete generation shows an error. Translation is a separate existing service.
6. On two eligible test accounts use fictitious texts only. Test a changed plan, a question with no answer, short multilingual messages, revoked or expired permission, a blocked contact, a failed connection, rapid taps, a switched chat, quota exhaustion and a provider safety refusal. Check both platforms, small screens and screen readers. Verify that media stays out of AI requests.

## Local verification

From the source directory run `node --test tests/message-assist.test.cjs tests/database-message-assist.test.cjs`, `npm run typecheck` and `deno check --node-modules-dir=manual supabase/functions/assist-message/index.ts`. Tests use simulated storage, mocked HTTP, React Native components and an isolated PostgreSQL fixture. Live model output, latency and physical device behavior still need staging verification.
