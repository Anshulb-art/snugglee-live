# Room cost controls — 20 October 2026

This is a source review, not an account invoice or a profit forecast. Actual
provider bills, contract discounts, credits, credentials and traffic were not
inspected. No provider was switched, purchased or cancelled by this change.

## Implemented request savings

- Tabs and profile share one unread-summary stream per signed-in account. It
  has one in-flight request and a 15-second foreground fallback. The final
  subscriber removes its timer, listener and cached counts. Old-account and
  old-foreground responses cannot restore stale badges.
- Room chat reads messages while the room is visible and the app is active.
  Its existing 8-second fallback and immediate Realtime refresh remain. Hidden
  or backgrounded chat keeps the current transcript and draft and performs one
  catch-up on return. The Realtime subscription itself remains connected;
  this does not eliminate Realtime usage or all network traffic.
- Voice transport, microphone controls, room presence and token renewal were
  not slowed to achieve these savings. No new service or dependency was added.

These changes remove redundant reads. Their cash savings depend on usage and
the account's included allowances; no measured monthly saving is claimed.

## Current cost-bearing architecture

Agora remains the default room voice provider in `app.config.js` and
`useRoomVoiceEngine.ts`. The separate game voice path also uses Agora.
LiveKit's room adapter is gated by the client provider choice and the backend
`RTC_PROVIDER`/`LIVEKIT_PILOT_ENABLED` configuration. Bundling an SDK does not
mean its traffic has replaced Agora or that the voice bill has disappeared.

The inspected games use project code. Artwork and game music are bundled local
assets; this update adds no paid third-party game or music SDK. Hosting,
bandwidth, voice, database, distribution, support and any applicable asset or
music rights remain separate operating costs.

Open-source LiveKit has no server-software licence charge, but operating it
still requires servers, outgoing bandwidth, TURN, Redis for distributed
deployments, monitoring, security maintenance and backups. Self-hosted LiveKit
places each room on one server. A provider migration requires a regional pilot,
voice-quality and reconnect tests, moderation enforcement, load measurements
and rollback before production traffic is moved.

Registered users do not determine the voice bill. Budget from participant
minutes and average concurrency, including listeners and the host, then include
regional bandwidth and provider allowances. A host excluded from the guest-seat
count still consumes voice resources while connected.

## Profit and quality

Plan from revenue excluding VAT or sales tax due, then subtract store/payment
fees, host and agency payouts, refunds and fraud, voice/infrastructure/tools,
moderation, support, accounting and marketing. Company tax applies to the
applicable taxable profit; personal withdrawals can have separate consequences.
Do not subtract VAT twice when a marketplace already remits it. Payout rates and
current regional store terms need an explicit commercial policy.

No zero-lag, million-user monthly-cost or maximum-profit guarantee is established.
Phone performance depends on the device, active effects, audio participants and
network conditions. Real-device and representative load tests remain necessary.

The earlier [backend readiness report](backend-release-readiness.json) records
missing Agora customer credentials and an unconfigured provider-moderation
dispatcher. Those findings have not been resolved or revalidated in this source
change, and it should not be described as full production safety certification.

## Primary references

- [Agora RTC pricing](https://docs.agora.io/en/realtime-media/rtc/reference/pricing)
- [LiveKit self-hosting](https://docs.livekit.io/transport/self-hosting/)
  and [distributed routing](https://docs.livekit.io/transport/self-hosting/distributed/)
- [Supabase pricing](https://supabase.com/pricing)
- [Expo pricing](https://expo.dev/pricing)
- [Supabase JavaScript RPC](https://supabase.com/docs/reference/javascript/rpc)

The Supabase changelog and JavaScript RPC documentation were checked for this
update. No RPC signature, table policy, authentication rule or database schema
was changed by these request controls.
