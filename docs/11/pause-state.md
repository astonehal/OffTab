# Issue 11: Pause state (2026-12-29)

Paused at the user's request before the human task T3. Phase 3 (implementation); requirements and design are approved.

## Where things stand

| Task | State | Commit |
|------|-------|--------|
| T1 picker, unit tests, early look | done | 80787ad |
| T2 browser tests (`e2e/picker.spec.ts`) | done | 439339f (fix), 55d4dda |
| T3 try-out in the browser (human) | not started | - |

`verify.sh` at 55d4dda, clean tree: lint, typecheck, test (1141 passed), build and test:e2e (250 passed, 26 skipped) all exit=0.

Open failures: none. No servers are running. Nothing is pushed.

## To carry into implementation.md

- **Screenshot tolerance raised from 2 to 24** (of 255) in `e2e/fretboard.spec.ts` (issue 9 AC4) and `e2e/highlight.spec.ts` (label inside dot). With the native select on the page, screenshots of the untouched neck differ along line edges by up to 18, which made issue 9 AC4 fail intermittently (7 of 20). Cause in Chromium not known. These two checks now miss changes of 24 or less. After the change AC4 passed 120 of 120 and an added hover effect still failed it. Name this at the Phase 3 gate.
- AC2's browser test times until the neck is redrawn and laid out, not until the next painted frame (frame waits reached 415 ms under parallel headless load; the app's update took at most 33 ms).
- Not covered by automation: AC11 left-handed (no control drives it), the look of the open list, Escape in the open list, real screen reader speech. AC12 contrast was measured at 1920, 1024, 800, 640, 480, 400 and 360 px.
- At 360 px the label sits beside the control for C major and above it for A minor and C# minor.

## Resume here

1. Set up T3: copy `tracks/slow-blues.mp3` and `.json` to `tracks/test-minor.mp3` and `.json` (do not overwrite existing files); in the copy set the title to "Test minor" and the key to `{ "tonic": "C#", "mode": "minor" }`. Start `npm run dev` in the background.
2. Give the user the T3 steps from `docs/11/design.md` ("T3 route and clicks") with the expected result of each, and wait. Do not tick T3 off with automation.
3. Delete the two `test-minor` files and stop the dev server.
4. Write `docs/11/implementation.md`, run `verify.sh` and `check-phase3-gate.sh 11`, push `issue-11`, run the Phase 3 gate.
