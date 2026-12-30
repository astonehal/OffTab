# Issue 14: Implementation

## Tasks

| ID | Type | Result | Notes |
|----|------|--------|-------|
| T1 | claude-code | done | Transport and time formatting, 31 tests. f1c59e3 |
| T2 | claude-code | done | `/api/audio` on dev and preview. 0d8b5ff. File symlinks cannot be created here, so link tests use directory junctions |
| T3 | claude-code | done | Player engine and `fetchAudio`, fake-context tests. 73a3fe8. `pauseAt` at the end returns STOPPED |
| T4 | claude-code | done | Controls wired into Practice. c0cc0ce. Adds test-only `src/components/fakeAudio.ts`; no sideways scroll at 1280 or 360 px |
| T5 | human | done | 2026-12-30, tried c0cc0ce: "Looks and sounds good.  Would there be a way to stop the stutter when seeking?" The stutter fix is T6 |
| T6 | claude-code | done | Drag seeks once on release, four arrows 5 s. 8f55781. Checked in Chromium: one stop and start per drag |
| T7 | claude-code | done | Generated audio fixtures, updated browser tests. 85bba45, ba129c3. Also changed specs outside the task's list (fretboard, highlight, picker, boxes-bfcache); fretboard AC6/AC10 allow more Tab presses; boxes AC16 now expects Play and Stop buttons |
| T8 | claude-code | done | README. 4d69c72, documentation only |
| T9 | human | done | 2026-12-30, tried at b9d6588: "All looking good" |
| T10 | claude-code | done | Review round 1: thumb held past the end plays on (design amendment). f62e968 |

Other review round 1 fixes: leading slash in the address keeps playing (7491329); a download given
up before it starts is not logged as an error (c92e5c7). Review round 2: a press on the slider
while it is disabled is ignored (f125261).

## Blockers encountered

None. Two tests failed once during T7 (`PracticeView` issue 13 AC11, `fretboard.spec.ts` AC10); both
were traced to not waiting for the audio to load and were fixed.

## Open decisions and deferred findings

| Item | Raised | Decider | State |
|------|--------|---------|-------|
| Stutter while dragging the slider | T5, 2026-12-30 | user | done (T6, tried in T9) |
| Real `.m4a`, `.aac`, `.flac`, `.ogg`, `.opus` files: not tried by the user ("Not tried" at the gate); untested | T9, 2026-12-30 | user | owner-accepted |
| How a screen reader announces the slider while playing (AC14) | design, 2026-12-30 | Phase 4 | not checked |

## Verification

`verify.sh` at b9d6588, clean tree:

- RESULT step=lint exit=0
- RESULT step=typecheck exit=0
- RESULT step=test exit=0 (1447 passed)
- RESULT step=build exit=0
- RESULT step=test:e2e exit=0 (371 passed, 41 skipped)
- RESULT commit=b9d6588 dirty=0

## Status: APPROVED
