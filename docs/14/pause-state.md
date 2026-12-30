# Issue 14: pause state (2026-12-30)

Paused at the user's request before T9, the listening try-out (Phase 3, implementation).
Requirements and design are APPROVED. Nothing is pushed. No agents or servers are running.

## Resume here

1. Start the dev server in the background: `npm run dev -- --port 5173 --strictPort` (if the port
   is taken it is probably the user's own server; use it).
2. Give the user T9 and wait for the answer. In Chrome or Edge:
   1. Open http://localhost:5173/library, open `offtab-try-tone`, press Play and listen (one note a
      second up an A minor scale).
   2. Drag the slider while playing: the sound should carry on undisturbed and jump once on release.
   3. Click elsewhere on the slider: say whether a single jump clicks or glitches (a very short
      fade would be the fix).
   4. Tab to the slider: all four arrows move 5 s, Home and End go to the start and end.
   5. Pause, Stop, Play.
   6. While playing, go to Library and Review and back (nav links and browser Back).
   7. Open another track while playing.
   8. Reload, then press Play.
   9. Try their own `.m4a`, `.aac`, `.flac`, `.ogg` and `.opus` files where they have them.
3. Act on anything they report, then write `docs/14/implementation.md` (below), run `verify.sh` on
   a clean tree, commit, run `check-phase3-gate.sh 14`, push, and run the Phase 3 gate. Delete this
   file in the first commit after the steps above are done.

## Task results so far

| ID | Type | Result | Notes |
|----|------|--------|-------|
| T1 | claude-code | done | f1c59e3 |
| T2 | claude-code | done | 0d8b5ff. File symlinks cannot be created here, so link tests use directory junctions |
| T3 | claude-code | done | 73a3fe8. `pauseAt` at the end returns STOPPED |
| T4 | claude-code | done | c0cc0ce. Adds test-only `src/components/fakeAudio.ts`; screenshots at 1280 and 360 px, no sideways scroll |
| T5 | human | done | 2026-12-30, tried c0cc0ce: "Looks and sounds good.  Would there be a way to stop the stutter when seeking?" The stutter fix is T6 |
| T6 | claude-code | done | 8f55781. Checked in Chromium: one stop and start per drag, on release |
| T7 | claude-code | done | 85bba45, ba129c3. Specs outside the task's file list also changed (fretboard, highlight, picker, boxes-bfcache); fretboard AC6/AC10 allow more Tab presses; boxes AC16 now expects Play and Stop buttons |
| T8 | claude-code | done | 4d69c72, README only |
| T9 | human | not started | |

Two tests failed once during T7 (`PracticeView` issue 13 AC11, `fretboard.spec.ts` AC10); both were
traced to not waiting for the audio to load and were fixed.

## Verification

`verify.sh` at 4d69c72, clean tree: lint, typecheck, test (1447 passed), build and test:e2e
(371 passed, 41 skipped) all exit=0.

## Local files

`tracks/offtab-try-tone.wav` and `.json` (git-ignored) were generated for the try-outs; safe to
delete. The user's `tracks/slow-blues.mp3` is 0 bytes, so it shows "cannot be played".
