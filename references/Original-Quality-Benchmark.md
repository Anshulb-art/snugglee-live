# Snugglee quality benchmark

15 September 2026 · Reference review against source release 3.8.6

## Direction

Snugglee should compete through distinctive collectible artwork, clear social screens, satisfying motion, and dependable live interactions. The current implementation is a foundation; the reviewed screens do not yet meet the richness of the premium collectibles in the supplied references.

The intended identity is warm, expressive, and premium: soft light surfaces for browsing and conversation, deep violet surfaces for live rooms and collections, and carefully controlled gold highlights. These should share typography, spacing, navigation, and interaction rules. Premium tiers need visibly different silhouettes and craftsmanship, with colour supporting their identity.

This document records a review and proposed acceptance criteria. It does not change application code, membership economics, or deployed services. It does not certify market leadership.

## What the references establish

These are observations of the supplied screenshots. Motion quality, voice quality, transaction reliability, and performance cannot be established from still images.

| Reference | Visible strength | Application to Snugglee |
| --- | --- | --- |
| ViYa | Distinct membership collections, elaborate rank artwork, explicit reward milestones, and extensive cosmetic categories | Give each collection a recognisable visual identity and make unlock requirements understandable |
| WePlay | Readable light social screens, colourful illustrated products, organised shop categories, and clear activity/task presentation | Keep browsing and conversation easy to scan while letting the artwork provide personality |
| Ahlan | Dramatic VIP heroes, active/locked privilege grids, cohesive dark shop cards, and profile context inside private chat | Make premium benefits tangible and show a useful preview in the place where the item will appear |
| Maza | Extensive level-specific badges, frames, entrances, profile decorations, and explicit reward durations | Show the progression journey clearly and make later rewards feel meaningfully different |

Representative source images: WePlay 1000118489–1000118494 and 1000118524; Ahlan 1000118529–1000118544, 1000118556–1000118573; Maza 1000118640–1000118675. ViYa observations use the earlier reference batches in this conversation.

Some captures also show text obscured by floating promotions, cropped product names, and artwork still loading. These are useful states to design around; they do not establish that those apps fail persistently. Snugglee should reserve space for controls and provide designed loading and failure states.

## Findings in Snugglee 3.8.6

Reviewed local sources include `src/components/TierEmblem.tsx`, `AvatarFrame.tsx`, `MembershipBenefits.tsx`, `AnimatedEntranceSequence.tsx`, `entrancePlayback.js`, `MomentsFeed.tsx`, `ProfileCover.tsx`, `src/screens/ProfileScreen.tsx`, `MembershipScreen.tsx`, and the shared theme files. Existing rendered fixtures reviewed: `386-vip.png`, `386-moments.png`, and `gifts.png` under `diagnostics/ui-preview`.

The fixture avatars, posts, and balances are test data. Their placeholder media is not evidence that production users see those placeholders.

| Priority | Finding | Required improvement |
| --- | --- | --- |
| High | Tier emblems use relatively simple shield geometry; higher tiers add wings, crown details, and colour variations | Commission or create a coherent original emblem family with richer material rendering and more distinct silhouettes; review it at actual display sizes |
| High | Avatar frames largely share circular gradients with a small set of ornaments | Develop recognisable frame collections with consistent lighting, clean transparency, clear face openings, and visible differences between tiers |
| High | Profile styles include labels at 6.4–9 logical units; several supporting labels are small and muted | Increase useful text sizes and simplify crowded arrangements before shrinking labels |
| High | The shared light-theme secondary colour `#9698A2` has approximately 2.87:1 contrast on white | Replace this pairing for essential small text and measure rendered foreground/background combinations |
| High | Theme files coexist with many hardcoded screen-specific colours and sizes | Establish semantic tokens and migrate complete journeys to a consistent system |
| High | The reviewed gift tray truncates several product names | Show full names, currency, price, recipient, quantity, and duration in an accessible item detail view before purchase/send |
| Needs device evidence | All 16 current entrance definitions use 16-frame atlases at 24 fps; playback repeats the frames during a four-second sequence | Inspect the actual motion, including loop boundaries, transparency, and entry/exit choreography; profile it while voice and chat are active |
| Preserve | Entrance movement is confined to the overlay, with pointer events disabled | Keep the room, microphone controls, and chat position stable and usable |
| Preserve | Membership screens expose thresholds, benefit details, ownership actions, and expiry information | Improve presentation while keeping these real state distinctions and clear rules |
| Release blocker pending confirmation | The existing 3.8.6 verification record reports missing live room/membership backend components and no signed physical-phone acceptance test | Confirm service activation and complete two-device acceptance before describing the release as ready |

The last row is the previously recorded deployment status, not a new live inspection. Existing tests and browser fixtures are useful evidence but do not establish native voice performance or successful deployment.

## Proposed acceptance criteria

### Artwork and collections

- Create an original Snugglee art language: consistent light direction, metal finish, gemstone treatment, edge highlights, and shadow softness.
- Preserve a recognisable silhouette at small size. Review tier badges at 24, 48, and 128 logical units, and avatar frames with real portraits at room-seat and profile sizes.
- Review enlarged source artwork for damaged edges, unintended halos, distorted anatomy, inconsistent perspective, and text artifacts.
- Keep labels and tier numbers as crisp application text where possible. Include accessible names independently of artwork.
- Inspect every premium item on light, dark, and photographic backgrounds. Premium artwork must retain clean transparency and a clear focal subject.
- An item shown in a shop preview must match its equipped appearance. Record the source asset, version, dimensions, and playback requirements.

### Layout and readability

- Proposed product defaults: 16-unit body text, 14-unit secondary text, and 12-unit metadata. Essential names, prices, expiry, and actions must remain legible without zooming.
- Apply a coherent spacing scale and shared card/button rules across Profile, Shop, VIP, My Bag, Moments, and Rooms.
- Use at least 48×48 dp touch areas for primary interactive controls, following [Android touch-target guidance](https://support.google.com/accessibility/android/answer/7101858?hl=en).
- Target at least 4.5:1 contrast for normal text and 3:1 for qualifying large text, using [W3C contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). These checks alone do not establish full accessibility conformance.
- Check widths of 320, 360, 390, and 430 logical units, increased system text size, Android system bars, and the open keyboard. No unreachable primary action or overlapping critical content.
- Test long names, emoji, Hindi, and Arabic text. Where truncation is appropriate in a list, provide the complete value in its detail view.
- Reserve space for bottom bars and floating room controls. Effects and promotions must not hide names, prices, message composition, or microphone actions.

### Motion and performance

- Aim for a responsive 60 Hz interface on the named supported Android test devices. React Native describes a roughly 16.67 ms frame budget at 60 fps and advises measuring performance in release builds: [React Native performance guidance](https://reactnative.dev/docs/performance).
- Source animation frame rate is a separate decision. A deliberately authored 24/30 fps effect can run inside a responsive interface; raising a frame-rate number does not create better artwork or more animation detail.
- Every flagship entrance needs a deliberate arrival, readable focal moment, and clean exit. Check loop seams and avoid uncontrolled flashes or large scene jumps.
- Keep the user's existing requirement: only the effect moves; the voice-room screen remains intact.
- Preserve touch access and audio continuity while an entrance or gift plays. Bound simultaneous effects and pause unnecessary offscreen animation.
- Provide a reduced-motion presentation and a graceful fallback when artwork cannot load.
- Record frame timing, memory, device model, build version, and network conditions for a repeatable room session. Native smoothness remains unverified until measured.

### Complete user journeys

| Journey | Acceptance evidence |
| --- | --- |
| Discover → join → speak → leave | Two accounts on separate devices; correct public/private admission, microphone control, audio, reconnect, and cleanup |
| Preview → buy/claim → equip → room/profile | Correct item and price; one debit or eligible claim; ownership survives restart; other users see the equipped style |
| Gift → recipient → receipt → balance | Correct currency, quantity, recipient, and visible result; a retry cannot duplicate the debit |
| Membership → reward → expiry | Requirements are understandable; eligible users can claim; ineligible users see the reason; expired items behave consistently |
| Post → view → react → comment → delete | Upload state, media quality, persistence, and failure recovery work through the complete journey |
| Profile → photo → chat | Full photo opens correctly, identity remains clear, chat preserves the intended recipient, and Android back behaves predictably |

Every journey needs loaded, empty, slow, failed, and retry states. A styled button or successful mock demonstration is not sufficient acceptance evidence.

### Product clarity

- Express value through the artwork, preview, and actual benefit. Replace vague promotional copy when it delays understanding the feature.
- Distinguish owned, equipped, claimable, locked, expired, and unavailable states.
- Show currency, duration, eligibility, and renewal behaviour before a consequential action.
- Keep Snugglee's current economy separate from competitor observations. Changes to currencies, tier thresholds, daily coin grants, or purchased privileges require their own product and implementation decision.

## Recommended implementation sequence

1. **Representative collection and room slice:** establish the revised tokens and art direction using a tier emblem, avatar frame, entrance, chat bubble, and gift. Show them in membership, shop preview, an actual profile, and an actual room. Keep stable identifiers and ownership behaviour.
2. **Complete the collection system:** expand the approved artwork treatment across all existing tiers and products; unify preview, requirements, duration, claim, and equip presentation.
3. **Improve social surfaces:** apply the same typography and component system to Profile, Moments, room discovery, chat, and rankings. Reduce clutter and give photos and people enough space.
4. **Native acceptance:** activate the required services, install the signed release build, and verify voice, purchases, media, recovery, and motion on real devices before release.

Start with a polished vertical slice to establish a reproducible quality bar. Expanding the catalogue should follow evidence that the first collection looks good, behaves correctly, and performs well.

## What would support a claim of being better

Visual preference can be assessed through side-by-side reviews using comparable content and screen sizes. Ease of use needs observation of people completing the same tasks. Reliability needs real-device evidence, including audio and purchase recovery. Broad superiority over all four apps has not been demonstrated by this review.

The next milestone should therefore produce an improved working slice, before/after visuals, native performance evidence, and a concise record of the remaining gaps. Quality claims should follow those results.
