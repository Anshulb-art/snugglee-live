# Game music and visual update

The package now includes the original musical assets that were absent from the text handover: 27 distinct stereo AAC scores for the 25 games and the two room activities. The sixteen-bar loops range from 36.226 to 56.470 seconds, use 44.1 kHz stereo at 96 kb/s, and total 14,983,760 bytes. The composer synthesizes the notes and percussion without third-party samples. The arrangement has harmony, bass, melody and restrained percussion rather than a repeated notification beep.

Music stays opt-in and remembers each game's choice. It loops locally, becomes quieter while listening to game or room voice, pauses when the game closes or the app backgrounds, and does not request microphone permission or change global voice routing. Native playback failures remain visible until playback actually recovers. Switching off and on after a decoder failure reloads that game's source. Preference-save failures remain visible even when playback succeeds.

`GameArtwork.tsx` replaces the game covers with original, static vector board motifs. Pool, carrom, chess, Jackaroo, cards and the other games use a consistent palette and clean shapes. These illustrations scale without stretching, require no image downloads, and use no platform-dependent emoji. Moments uses a photo-library icon, and Truth or Dare uses a conversation icon. Home action labels are larger and have explicit accessibility labels.

## Reproduce and verify

- Generate all original scores: `python3 scripts/compose-game-music.py` (NumPy, SciPy and FFmpeg).
- Decode and verify every file: `python3 scripts/verify-game-music.py` (NumPy, FFmpeg and ffprobe).
- Focused checks: `node --test tests/game-music.test.cjs tests/game-artwork.test.cjs tests/party-game-music.test.cjs tests/audio-session-coexistence.test.cjs`.

The generator encodes and decodes a temporary file before atomically replacing a published score, so an unsuccessful encode cannot truncate a working asset. `assets/game-music/manifest.json` records each title, arrangement, duration, byte count and SHA-256 hash. `game-music-validation-current.json` records the actual complete-file decode, duration, peak and RMS checks. `game-artwork-preview.png` is a rendered illustration contact sheet used for visual review.

Seventeen focused checks pass. The game board and matchmaking regression run also passed (60 checks before the final asset and party integration tests were added). The visual contact sheet was inspected. These checks do not establish listening preference, speaker loudness, AAC loop behavior on every native player, or voice/music behavior on physical iPhone and Android hardware; those still require an installed build.
