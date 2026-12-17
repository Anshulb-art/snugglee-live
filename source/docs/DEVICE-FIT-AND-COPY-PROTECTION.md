# Device fit, smoothness and copy protection

Review round of 18 December 2026. It covers three requests: every screen must work from small
phones to the largest ones, games should feel smooth, and the app should be hard to copy.

## 1. What was measured

Nothing here ran on a real phone. The game screens were drawn by a review tool that turns the app's
screens into web pages and lets a headless browser measure them.

| Check | Result |
| --- | --- |
| All 25 games, 235 saved moments from random matches, 9 screen sizes (320×568 up to 880×720), two seats each: 2,610 screens | Nothing sticks out sideways, no cut text, no button under 32 points |
| Same with long names in Latin, Arabic and Japanese script | Names shorten with "…" as designed |
| Same with the phone's text size at 130% | Fits |
| Text size at 200% on a 320 point screen | One Snakes hint runs 38 points off screen (not fixed yet) |
| 20 random pool matches, 6,846 screen drawings | No drawing errors |

Sizes used: 320×568 and 360×640 (small Android phones), 375×667 (iPhone SE), 393×852 (iPhone 16
and 17), 412×915 (most Samsung Galaxy phones), 440×956 (iPhone 16, 17 and 18 Pro Max, all
1320×2868 pixels at 3×), 600×960, 768×1024 (tablets, Galaxy Z Fold opened) and 880×720 (a foldable
held sideways).

## 2. What was wrong and what changed

- **Pool and Carrom: the shoot button was below the screen edge** on every phone, so each shot
  needed a scroll. Pool now puts the player cards beside the table and the aim, power and shoot
  controls in two rows; table and controls share one screen from 393×852 upward and need a much
  smaller scroll below that. Carrom keeps its three full-width sliders but the shoot button now
  sits directly under the board, and the board shrinks on short phones so both stay visible.
- **Tablets and foldables: boards grew taller than the screen.** A chess board was 692 points on a
  696 point screen. `boardFit.ts` limits the board column on wide screens only; upright phones are
  unchanged.
- **Explore, Live, Help Centre and Rankings used a fixed gap at the top** (48 to 54 points). Phones
  with a camera island need 59 to 62. They now use the larger of the old gap and the device's own
  safe area plus 12.
- **The home banner read the screen width once at start-up**, which is wrong after a fold, a
  rotation or split screen. It now follows the window.
- **Refresh pace.** The game screen asked the server every 2.5 seconds whatever was happening. It
  now asks every 1.5 seconds while you wait for someone else's move and every 3 seconds on your own
  turn. Other players' moves show sooner; a two-player match makes about 25% more requests.

Files: `src/gaming/boardFit.ts`, `src/gaming/refreshPace.ts`, `PoolBoard.tsx`, `CarromBoard.tsx`,
`BoardGameHub.tsx`, `HomeHeroCarousel.tsx`, four screens, and `tests/board-fit.test.cjs` (8 tests).

## 3. Still open

- Dice, Dominoes, Draw, Spy, Sea Battle and Memory are longer than one screen on phones. They
  scroll; nothing is cut off. Dominoes shows one tile per row at 320 points wide.
- Games still ask the server on a timer. Instant updates need the server to push changes
  (Supabase Realtime broadcast from `game-hub`), which is a server change that needs the real
  project to test.
- 548 tests need packages that are not installed in the review workspace (almost all need
  `react-test-renderer`) and did not run here. They include the existing pool, carrom and
  game-screen tests, so run `npm test` once before merging. Of the 890 tests outside the database
  suite, 322 ran and passed; none that passed before this round fails now.
- A real-device pass is still needed: one small Android phone, one iPhone, one large phone.

## 4. Copy protection

Checked on 18 December 2026 across all 23 branches and all 109 commits:

- No password, server key, signing file or `.env` file was ever committed. The only key-like
  strings are placeholders and the public Supabase key, which is meant to ship inside the app.
- Server keys are read from Supabase secrets. Voice tokens are made on the server. The build
  refuses to start if a secret is put into public configuration (`scripts/public-config-guard.cjs`).
- Android release builds are minified and shrunk, backups are off and plain HTTP is off
  (`plugins/withReleaseHardening.js`). The JavaScript ships as Hermes bytecode.

The one large gap: **the GitHub repository is public.** Anyone can download the full source, the
database design, the server functions, the staff console, the artwork prompts and the build
scripts. Making it private is one setting: repository → Settings → General → Danger Zone →
Change repository visibility → Private. Forks made before that stay with whoever made them; the
repository shows none today.

What no setting can do: stop someone from imitating the look and ideas of a published app, or from
unpacking an installed app. What protects the business is that a copy has no access to the server,
the users, the payments or the name. Worth doing before launch:

1. Make the repository private.
2. Register the app name and logo as a trade mark once the name is final.
3. Add app attestation (Play Integrity, App Attest) so the server only answers the real app.
4. Keep the staff console and the admin role list out of any public place.
