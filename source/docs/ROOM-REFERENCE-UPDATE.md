# Illustrated rooms and simpler setup

This update follows the supplied 140.66-second live-room recording: portrait artwork across the room, one centered host above the guest grid, compact translucent chat and controls, and secondary tools in sheets. The recording visibly uses a ViYa-style interface. Cuddle quality is the requested design target; this update does not claim exact Cuddle parity.

## What changed

- Four original portrait scenes—an evening lounge, moonlit garden, ocean loft and golden lounge—support the existing twenty room moods. Backgrounds are static, bundled locally and share the same renderer in the picker preview and live room. Readable overlays keep controls above the artwork. Exact generation prompts and asset hashes are in `room-background-artwork.json`.
- Creating a room now shows its name, background preview and guest mic count first. Description, language, privacy, gifts and games remain under Room options. The password field appears only for a private room. Safe-area spacing and a pinned create button address the status/navigation overlap shown in the supplied screenshots.
- The saved room theme now reaches the actual live-room backdrop. A real seated owner appears above the guests; the default nine-seat layout is host + four + four. Arbitrary server seat numbers, unavailable seats and an unseated owner remain accurate. Short phones compact the stage; large text reduces guest columns.
- Header, chat, composer and toolbar use restrained translucent surfaces. Existing chat visit boundaries, messages, requests, microphone restrictions, speaking indicators, frames, gifts, games, music, reporting and leaving remain intact.
- Hosts can preview backgrounds in Room settings and apply them through the existing host-authorized upload/settings flow. An uploaded builtin filename records its mood through the existing background URL field. The original room theme remains available through Use original room theme. A missing remote image falls back to bundled art.
- Room creation requests a post-admission background reset so a reused primary room displays the theme chosen during setup. It runs only for the admitted room owner, once per creation request, with an explicit retry after failure. No room membership is fabricated and no admission or ownership check is bypassed.
- Files are retained after an uncertain save response because the server may already have committed their URL. This prevents a successful room setting from pointing at a photo deleted by client cleanup. Unreferenced upload cleanup remains a separate storage maintenance concern.

## Scope and acceptance

No SQL, deployed function, voice transport, wallet, prize, entitlement, role or signing change is part of this update. The reference video's prices, seat locks, wagers, PK and lucky-bag mechanics were not treated as instructions to change the economy. It contains no entrance or gift cinematic from which visual parity could be established.

Native-component tests use mocked native primitives and sample data. Static inspection sheets are source-derived approximations, not screenshots from an installed app. They cannot certify Yoga layout, native text shaping, keyboard behaviour, animation frame rates, real voice quality or low-end phone memory. Verify those on signed Android and iPhone builds, including theme switching, custom photos, primary-room reuse, large text, denied permissions, interrupted uploads, reconnect and background/foreground transitions.

The original source and the previous cumulative game/profile/artwork update were recovered after temporary workspace maintenance, with UTF-8 hashes, archive CRCs and the previous patch checked before continuing. Earlier source and artwork changes were retained. Current results and their limits are in `room-reference-verification.json`.

No new signed APK/IPA or update was published. The phone installation stays unchanged until a compatible signed release is delivered through the existing Expo/EAS project and signing lineage. Android/iOS Metro exports are inputs to that release, not installable app files or device acceptance.
