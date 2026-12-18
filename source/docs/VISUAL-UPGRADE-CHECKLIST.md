# Visual upgrade: audit and checklist

Started 18 December 2026 from the owner's brief: rooms that feel like places, lively emoticons,
moving frames and badges, cinematic entrances and gifts, voice-responsive microphones, premium
cards and bubbles, ambient decoration, VIP and family experiences, micro-interactions and original
artwork everywhere.

The audit below was made by searching the code and listing the artwork files. It says what exists,
not how good each picture looks; that needs a pass on a phone.

## What exists today

| Area | In the app now | Gap |
| --- | --- | --- |
| Rooms | 11 painted scenes, room themes, backdrop and motif components | No moving light, particles or decoration found in the backdrop, surface and motif components |
| Emoticons | None in the live room. The old room screen had 16 "mic effects" made of emoji characters; the live room only has the heart | **Built in this round** (see below); not yet connected to seats |
| Avatar frames | Vector frame art, 5 nobility frame images, one shared pulse and sweep | No frame has parts of its own that move (wings, flames, petals) |
| Badges and crests | Three sprite sheets, level, tier and status emblems | No movement found in the badge and crest components |
| Entrances | The strongest area: 16 films, 17 atlases, 12 classic, vehicles and motorcycles | — |
| Gifts | 16 gift pictures and a gift tray | No combo system in the code |
| Microphone | Seats show rings that follow the speaker's volume | — |
| Cards, nameplates, bubbles | Identity card; chat bubbles and nameplates appear as items in the style shop, profile and membership code | Not reviewed in depth yet |
| VIP and Nobility | Ranks, crests, frames, arrival scenes | No family or club feature exists in the code |
| Micro-interactions | Press styling in 23 of 195 screen and component files | The haptics library is installed and used nowhere |
| Artwork | Vector and painted art in most places | Emoji characters still stand in for art in 4 files |

## Built in this round: room emoticons

Folder `src/room/emotes/`. New files only; nothing existing was changed.

- One original character: a big glossy round face with small plush ears, drawn as vector shapes
  with layered shading (no image files, no emoji characters), in twelve moods: Hello, Laugh, Love,
  Cry, Angry, Wow, Sleepy, Cool, Clap, Kiss, Shy and Party. A first, flatter version with a small
  face was rejected by the owner as plain and weak and was replaced the same day.
- Each mood has its own eyes, mouth, face movement, ear movement and effects (tear streams,
  hearts, steam, sleep letters, sparks, sunglasses, party hat, confetti, hands).
- `emoteMotion.ts` and `emoteCatalog.ts`: every movement is a list of numbers on one loop clock.
- `EmoteFigure.tsx`: `EmoteStill` (a still picture), `EmotePlayer` (pops in, loops, fades, then
  reports that it finished) and `EmotePicker` (the tray). All movement runs on the native
  animation thread, and the phone's reduce-motion setting shows the still pose instead.
- `emoteCode` gives each mood a short code (`e:laugh`) that fits the existing `room_reactions`
  record, ready for the next step.
- `tests/room-emotes.test.cjs`: 9 tests. Four deliberate faults each made a test fail.

Not done yet: a member cannot send one. That needs a rate-limited server call, the picker in the
room's action bar and the player over the sender's seat.

## Order of work

1. Connect emoticons to seats (server limit, picker, seat overlay).
2. Touch feedback: haptics and a press spring on the main buttons.
3. Living rooms: a light ambient layer for each scene.
4. Frames with moving parts for the top tiers.
5. Gift combos and a landing animation for each gift.
6. Review of bubbles, nameplates and profile cards; family feature (needs product decisions first).

## Limits of this review

Artwork here is drawn as vector shapes in code. Painted illustrations and video recordings cannot
be produced in the review workspace; previews are still pictures from a test browser.
