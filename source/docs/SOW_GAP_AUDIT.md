# Snugglee scope + feedback gap audit

This audit compares the November 2024 Final Scope of Work with the September 2026 product feedback and the current Milestone 2.3 codebase.

Status key: **Built** = usable app/backend flow is present. **Foundation** = schema/UI/security integration is present but a production provider/native module is still required. **Next native phase** = deliberately deferred until Snugglee moves from Expo Go to a native development build.

| Area | Current status | Milestone 2.3 result / next dependency |
|---|---|---|
| Phone authentication | Built for development | Supabase phone auth and fixed test OTP work. Real SMS remains blocked by Twilio compliance review. |
| Profiles / ID system | Built | Owner ID 1000, official/normal ID allocation, profile media, privacy/preferences, levels, social identity. |
| Moments | Built | Text + photo/video publishing to private Storage with signed media links. |
| Coins / Diamonds / Crystals | Built foundation | Wallet ledger, crystal center and catalog exist. Store billing/receipts still require Apple/Google native billing. |
| VIP | Built foundation | VIP tier/catalog/profile UX and backend state exist. Paid recurring subscriptions require store billing. |
| Aristocracy | Built foundation | Separate prestige ladder/state and profile identity exist. High-end animated assets remain art/native-animation work. |
| Badges / received gifts / Top 50 gifters | Built | Real-data sections and backend tables are present; empty states remain honest until activity exists. |
| User/Host/Gifter levels | Built | 1-100 server thresholds and progress UI. |
| Direct messaging | Built | Real conversations, unread state and realtime message refresh. |
| Image/video/audio messages | Built | Private 50 MB media Storage and signed links; image/video/audio picker flows. |
| Message translation | Foundation | Language preferences, Arabic/Bahasa Indonesia targets, translation cache and UI are built. A production translation provider must be connected server-side before generated translations are enabled. |
| Smart message suggestions | Built + Foundation | Safe local smart replies work now. Model-backed rewrite/summarize/tone features require a server-side AI provider. |
| AI moderation | Foundation | Moderation flag schema/provider boundary exists. Automated model/provider scoring and human-review dashboard remain. |
| Room creation | Built | Real rooms, language, privacy, seat count, games/gifts configuration. |
| Room chat | Built | Real Supabase room messages. |
| Host stream lock | Built | Host lock is stored server-side and database RLS prevents new normal joins while locked. |
| Private-room access | Security foundation | Database refuses public join. Invite/password admission UI/RPC is still required for invited users. |
| Host mute/kick/block | Built | Server-authoritative moderation RPC, temporary room bans, Owner protection and audit history. |
| Room moderator limits | Built | Room moderators can mute/kick; blocking remains host/admin restricted. |
| Mic-seat locking | Built | Server-backed seat lock states and host controls. |
| In-room reactions | Built | Live reaction UI and persisted reaction events. |
| Host music deck | Foundation | Host can upload/queue/pause/select rights-cleared audio and control mix level in room state. Actual audio injection into the live RTC mix needs Agora native media-player/audio-mixing APIs. |
| Real voice audio | Next native phase | Agora RTC integration, token Edge Function, active speaker, Bluetooth/audio route, AEC/NS/AGC and reconnect handling. |
| Gifts in rooms | Foundation | Gift UX/catalog exists; server-authoritative charging/creator diamond payout and animation playback still need the transaction RPC + premium assets. |
| Games | Foundation | Game hub exists. Real synchronized game engines/providers remain a separate integration phase. |
| Notifications | Built in-app / native push pending | In-app notification center plus automatic DM/follow notification creation. Remote device push requires Expo/EAS + FCM/APNs credentials. |
| Events | Built foundation | Host event creation/list/reminders exist. Full date/time editor and native push delivery remain. |
| Referrals / sharing | Built foundation | Referral codes/stats/share flow exists. Qualification/reward fraud rules need a server worker. |
| User analytics | Built foundation | Server-maintained message/room counters and dashboard. Accurate room-duration tracking needs presence/session timers. |
| Verification | Built foundation | Request/status workflow exists. Government-ID handling should be delegated to a dedicated KYC/identity provider. |
| Themes / localization | Built preferences | Runtime theme/language preferences including Arabic and Indonesian. Full translation of every UI string and RTL QA still needs a dedicated i18n pass. |
| Admin / Super Admin | Foundation | Roles, audit/safety data and mobile admin surface exist. Full web admin dashboard is still a separate deliverable. |
| GDPR / CCPA | Architecture foundation | Privacy controls/RLS/deletion-conscious schema exist. Production launch still needs formal retention/deletion workflows, DPA/vendor review, consent records and legal review. |
| Scale / performance testing | Not launch-complete | Indexes/RLS hardening exist. Load, stress, multi-region media, RTC concurrency and 10,000+ user testing remain pre-launch engineering. |

## Quality rule

No demo-only fake follower/gift/ranking data should be used to make Snugglee look populated. Catalog/configuration rows may be seeded; social activity should come from real users or explicitly labeled QA fixtures.

## Highest-value next native milestone

1. Agora RTC token service and native development build.
2. Real speaker/audience roles and server-synced mic seats.
3. Active-speaker aura, reconnect/network quality and audio routing.
4. Host music injection through Agora audio mixing/media player.
5. Server-authoritative gift charge/payout RPC and premium SVGA/Lottie gift/entrance/frame assets.
6. Remote push notifications and store billing.
