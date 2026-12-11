# Snugglee 3.8.11

The room screen exposed only a basic self-mute button and hid the main control panel from room admins. Empty seats could not be tapped, and listeners without a seat were incorrectly mapped onto the stage.

This release adds a dedicated microphone panel and per-member mic actions; routes changes through an authenticated, atomic database function; enforces host/admin target hierarchy; and prevents an outdated screen from controlling a new occupant of the same seat. Locking a seat revokes publishing permission; releasing restrictions preserves the member's own consent to turn on capture.

It removes the manual entrance-replay button and adds an explicitly labeled wallet coin balance beside free room hearts. The existing automatic entrances, Google login, icon assets, room moderation, membership features and signing identity are retained.

Migration: `supabase/migrations/20260915200844_individual_room_mic_controls.sql`. Already deployed to the existing production project. No Edge Function replacement was needed.

The new app screens require a new APK. The 3.8.10 APK is unchanged. Live audio remains blocked by the existing Agora co-host authentication setup requirement; the deployed token endpoint returned HTTP 503 during verification.
