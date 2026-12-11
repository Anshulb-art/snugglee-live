# CI report

Result: FAIL
Commit: b3c2fd6f57cd9f270ffd04aa88f439c99c037a14

## node version: ok
v22.23.5

## npm ci: ok

## typecheck: ok

## tests: failed (exit 1)
# tests 704
# pass 682
# fail 20
# skipped 2
not ok 386 - the live room opens games directly and suppresses a game panel when room games become disabled
not ok 387 - large text reserves more conversation space and opening the keyboard preserves the same chat controls
not ok 388 - More retains report and leave while host-only controls are grouped outside the everyday menu
not ok 389 - listener sees only the management scope allowed by its current role
not ok 390 - cohost sees only the management scope allowed by its current role
not ok 391 - host sees only the management scope allowed by its current role
not ok 392 - owner sees only the management scope allowed by its current role
not ok 393 - super_admin sees only the management scope allowed by its current role
not ok 394 - ending for everyone requires the destructive confirmation and uses the authenticated room action
not ok 395 - the actual chat keeps one heart control and its queued state mounted while menus and games change
not ok 396 - heart taps reach the full room layer outside chat and stage scrolling without intercepting controls
not ok 397 - a game deep link cannot open games in a room where games are disabled
not ok 398 - visit-scoped room children use distinct React keys to preserve chat and entrance identity
not ok 399 - the active room renders its saved theme and updates the shared backdrop after a host background change
not ok 400 - a recreated host room waits for its background reset and exposes retry without changing the room visit
not ok 401 - the integrated dock keeps one editable draft and one reaction session while games and gifts remain reachable
not ok 402 - the composer keeps its own row at 320dp and font scale 1
not ok 403 - the composer keeps its own row at 390dp and font scale 1.7
not ok 404 - square activities route to real game choices and retain activity identity while closed
not ok 405 - PK gifting preserves the intended recipient and refuses self, departed or disabled gifts

```
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# Subtest: tabs and profile share one foreground unread request stream and timer
ok 684 - tabs and profile share one foreground unread request stream and timer
  ---
  duration_ms: 62.87801
  type: 'test'
  ...
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# Subtest: background polling and refreshes pause, then one foreground read catches up
ok 685 - background polling and refreshes pause, then one foreground read catches up
  ---
  duration_ms: 15.811709
  type: 'test'
  ...
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# Subtest: a response from an earlier foreground epoch is ignored and followed by one catchup
ok 686 - a response from an earlier foreground epoch is ignored and followed by one catchup
  ---
  duration_ms: 15.723377
  type: 'test'
  ...
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# Subtest: switching accounts clears counts and drops a previous account response
ok 687 - switching accounts clears counts and drops a previous account response
  ---
  duration_ms: 13.497271
  type: 'test'
  ...
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# Subtest: the final unsubscribe clears listeners, timer and cached counts before remount
ok 688 - the final unsubscribe clears listeners, timer and cached counts before remount
  ---
  duration_ms: 11.391582
  type: 'test'
  ...
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# Subtest: failed reads preserve existing badges and a later poll can recover
ok 689 - failed reads preserve existing badges and a later poll can recover
  ---
  duration_ms: 9.565438
  type: 'test'
  ...
# Subtest: a queued refresh cannot start after its final consumer leaves
ok 690 - a queued refresh cannot start after its final consumer leaves
  ---
  duration_ms: 8.960432
  type: 'test'
  ...
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# Subtest: verification renders a plain blue check without loading crest artwork in collections or badges
ok 691 - verification renders a plain blue check without loading crest artwork in collections or badges
  ---
  duration_ms: 168.337486
  type: 'test'
  ...
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# Subtest: premium achievement and level badges retain their original atlas cells and fallback crests
ok 692 - premium achievement and level badges retain their original atlas cells and fallback crests
  ---
  duration_ms: 106.70925
  type: 'test'
  ...
# Subtest: official labels reuse the normal verification mark without duplicate announcements
ok 693 - official labels reuse the normal verification mark without duplicate announcements
  ---
  duration_ms: 7.324664
  type: 'test'
  ...
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# Subtest: voice renewal applies server demotion, stops music/capture, and recovers safely
ok 694 - voice renewal applies server demotion, stops music/capture, and recovers safely
  ---
  duration_ms: 109.005547
  type: 'test'
  ...
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# Subtest: renewal is single-flight and a late response cannot touch a released engine
ok 695 - renewal is single-flight and a late response cannot touch a released engine
  ---
  duration_ms: 44.659136
  type: 'test'
  ...
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# Subtest: unmute uses the freshly authorized publisher role even when the UI callback came from subscriber state
ok 696 - unmute uses the freshly authorized publisher role even when the UI callback came from subscriber state
  ---
  duration_ms: 31.550721
  type: 'test'
  ...
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# Subtest: iOS muted room join preserves headphones, tracks actual route, and stays muted after a system call interruption
ok 697 - iOS muted room join preserves headphones, tracks actual route, and stays muted after a system call interruption
  ---
  duration_ms: 32.326076
  type: 'test'
  ...
# react-test-renderer is deprecated. See https://react.dev/warnings/react-test-renderer
# Subtest: a delayed iOS permission answer cannot touch a left room or bypass a new moderation restriction
ok 698 - a delayed iOS permission answer cannot touch a left room or bypass a new moderation restriction
  ---
  duration_ms: 44.774575
  type: 'test'
  ...
1..698
# tests 704
# suites 0
# pass 682
# fail 20
# cancelled 0
# skipped 2
# todo 0
# duration_ms 154468.729587
```

