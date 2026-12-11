# Live-room entrance trigger fix — 3.6.4

## Live-room fix

- Entrance playback no longer depends on Agora `voice.joined`. A successful room membership check and equipped-cosmetics response are still required; voice being offline does not bypass room access.
- Membership and cosmetics are published together as one entrance snapshot, so a fast membership response cannot consume the entrance before its equipped SKU loads.
- The played flag is committed only when a valid effect is actually accepted for playback. No effect, a pending/error response, or a rejected start leaves the attempt available.
- Leaving the room invalidates pending responses. Re-entering resets the visit gate and cooldown, then waits for fresh data. Responses from another room/account cannot trigger an effect.
- Other-member detection also waits for the same coherent membership/cosmetics snapshot. Existing polling and single-active-entrance behavior remain; this is not a new broadcast/queue implementation.
- No migration, purchase/equip service, VIP pricing, database policy, renderer or artwork changes are included in this hotfix.

Stop the old Expo server with Ctrl+C. Extract the new ZIP into a new folder, preserve any local environment configuration you added, then double-click START-SNUGGLEE.cmd. Use the newly started development server in the app, equip your entrance, and leave/re-enter a real room.

Based on your 3.6 animated-entrance-store project. This ZIP is flat: package.json is at its root.

## Changes

- ALL SEVEN variants now use 4x4, 16-frame RGBA sprite atlases at a target 24 fps: infernal rider, private jet, thunder hypercar, dragon rider, neon hypercar, royal limousine and star cruiser.
- New realistic CGI-style sheets replace the thunder/dragon six-frame sets and the three legacy vector vehicle scenes. The bike/jet sheets from 3.6.2 are retained. Motion within the artwork repeats while the vehicle moves across the overlay.
- Every effect uses a shared 4,000 ms duration after images load; catalog previews repeat on the same four-second cycle. Room playback finishes automatically. The room retains its six-second loading/playback safety timeout. Leaving the room or an incoming replacement entrance can end playback early under the existing room event policy.
- Images preload before playback, do not remount every frame, and disable image fade transitions. Frame selection follows elapsed time; RAF and native motion are stopped on unmount.
- The room overlay is absolute, transparent and ignores touches. No room transform, scrolling or layout animation is applied. Every store and room entrance now routes through AnimatedEntranceSequence; EntranceVehicles is retained as unused source for compatibility, not as an active playback route. Physical-device verification is still needed for the reported screen shift.
- Purchase, VIP, official access, ownership, equip, catalog SKUs and backend files are unchanged. This update does not audit or newly guarantee those existing systems.

## Future SVGA/VAP integration

The visual boundary is `AnimatedEntranceSequence.tsx`. `ENTRANCE_ASSETS` maps the existing variant identifiers to visuals only. Register a native component with `registerEntranceRenderer('svga', Player)` or `registerEntranceRenderer('vap', Player)` at startup, then switch the appropriate visual entry to `{ format: 'svga', uri: '...' }` (or VAP).

The player receives `uri`, `compact`, `loop`, `durationMs`, `onComplete`. It must render transparently inside its parent, loop only in preview, honor durationMs for a room entrance, call onComplete once, handle load errors, and stop/release resources on unmount. The room's six-second watchdog still applies; adjust it deliberately for longer production assets.

No native SVGA/VAP decoder is included. Adding one will require compatible dependencies and a rebuilt development client. Renaming a PNG to .svga is not conversion. All seven variants now share this integration boundary; purchasing and equip logic do not need to change to replace their visuals.

## Artwork

Seven built-in image-generation sprite sheets are included (two retained, five newly generated), with their actual alpha channels preserved. These are realistic CGI-style AI-generated animations, not professionally authored SVGA/VAP assets; pose drift and loop seams should be reviewed on device.

Prompt specifications: all sheets requested a 4x4 transparent 16-frame loop, fixed camera/scale/anchor, full subject within each cell, realistic cinematic CGI and no text/environment. Subjects: silver jet with cyan exhaust/purple lights; skeleton biker with orange flames; midnight-blue hypercar with rotating wheels/cyan trails; black-gold limousine with warm glints/gold trails; titanium spacecraft with pulsing ion thrusters; pearl-white thunder hypercar with changing blue lightning; red-gold dragon and armored rider with a complete wingbeat cycle and embers. Exact new prompts are included in ARTWORK_PROMPTS.json. Built-in image generation was used, not the CLI fallback.

## Verification

On Node 24+, run `node --test tests/*.test.cjs`: all 16 checks passed. Eight cover timing, duration, assets, routing and overlay isolation. Eight regression checks execute the real RoomScreen loader/self-entry effect with mocked Supabase responses and test delayed cosmetics, voice offline, query errors, membership failures, blur, re-entry, rejected playback and wrong-room/account snapshots. The tests do not connect to or modify a production database.

These are not physical-device UI tests or a live authenticated backend test. A full TypeScript/Expo build was not run here because project dependencies and a cached TypeScript compiler were unavailable. Run `npm run typecheck` after installing dependencies on your machine. If an entrance still fails, inspect the server console for 'Entrance cosmetics could not be loaded' or 'Room membership could not be loaded'; backend permissions must be diagnosed separately, not bypassed.

On your device: preview and equip each of the seven effects, enter a room, time the four-second playback, verify seats/header/chat/composer do not shift, confirm touches and microphone remain usable, and leave mid-animation to check cleanup. Repeat on both small and large screens. Test coin purchase, VIP access and official access against your configured backend before release.

## Windows

Extract this ZIP into a NEW folder (do not delete your working project). Open that folder and double-click START-SNUGGLEE.cmd. It switches to its own directory, verifies package.json, runs npm install, and only starts Expo if installation succeeds.

No dependency versions or backend configuration were changed. Preserve your existing local environment configuration if it was customized outside the original ZIP. Do not share secrets.
