# VIP and Aristocracy collection

The source retains eight VIP tiers and eight Aristocracy tiers, their existing names and their existing coin-based thresholds. It does not replace them with the competitor's 140 Wealth / 90 Charm levels. Existing gift prices, purchased balances, membership billing, crystal rules, ID allocation and moderation roles remain unchanged.

The collection now contains **16 new tier frames** and **64 signature-decoration rewards**, in addition to existing cosmetics, entrances, membership badges and progression. Each tier has its own frame. Existing full-screen entrances are mapped into the membership reward catalogue; their original shipped assets are preserved. The source migration targets the existing Snugglee database and retains its existing catalogue.

| Screenshot feature | Snugglee implementation and where it appears |
|---|---|
| Levels / badges | Existing eight-tier ladders, tier emblems, progress and profile/live-room badges |
| Frames | New tier frames plus existing Aurora, Royal, Sovereign and crystal frames; profile and live mic-seat rendering |
| Vehicles / entrances | Existing 16 entrance animations; previews and room playback; membership unlocks use that same renderer |
| Entrance bars | Arrival ribbons, from tier 1; play alongside the equipped entrance animation |
| Profile page border | Tier borders, from tier 2; profile cover and live-room profile card |
| Profile cover | Signature covers, from tier 3; profile and live-room card |
| Room aura | From tier 4; decorates the host's stage without granting microphone or moderation authority |
| Custom ID | From tier 6; a unique, case-insensitive 3–12-character alias beginning with a letter, shown as #alias on the profile and room card. Permanent account IDs are preserved; official/staff-like aliases are reserved. It is not a replacement numerical account ID or a new global search index. |
| Custom theme | From tier 7; choose a colour and upload an image; applied to profile cover and the background of rooms the user hosts. Original profile and room backgrounds stay saved underneath. |
| Exclusive banner | Tier 8; profile and hosted-room identity banner. This does not sell a homepage advertisement or guarantee promotion/ranking. |
| Chat / mic | Existing Royal Glass chat bubbles and Royal Throne seat styling |
| Reward bag / expiry | Claims and active items in membership pages and My Bag; expiry shown, one equipped item per category, server-enforced access |

Arrival ribbons, profile borders/covers and room auras last **7 × tier days** per claim. Custom IDs, custom themes and exclusive banners last **7 days**. VIP claims end no later than the current VIP expiry. An active repeat claim does not extend its expiry. After expiry, a still-eligible member can claim again. Higher tiers include earlier collections through the tier selector and “Include earlier tiers” filter.

Custom theme images reuse the existing cover-upload validation and storage policy. Only the user's own membership image path can be saved. Unique custom IDs are checked atomically; a released or expired alias becomes available again. Membership provides decoration, not admin or host privileges. New decoration claims make no wallet debit and create no withdrawable reward.

The competitor's wallet recharge treasure chests, paid promotional banner placements, separate numeric/letter-ID products and numerical Wealth/Charm economics have not been invented or represented as implemented. This update completes the listed Snugglee membership presentation and entitlement flows; those distinct commercial systems require their own agreed rules.
