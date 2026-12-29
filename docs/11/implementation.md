# Issue 11: Implementation

## Tasks

| ID | Type | Result | Notes |
|----|------|--------|-------|
| T1 | claude-code | done | `ScalePicker.tsx`, `PracticeView.tsx`, unit tests, styles; 80787ad |
| T2 | claude-code | done | `e2e/picker.spec.ts`; 439339f (screenshot tolerance), 55d4dda |
| T3 | human | done | 2026-12-29, on 55d4dda: "All looks good" |

## Blockers encountered

- After T1, issue 9 AC4 ("clicking and hovering change nothing") failed intermittently (7 of 20). With the native select on the page, screenshots of the untouched neck differ along line edges by up to 18 of 255; why Chromium does this is not known. The pixel tolerance went from 2 to 24 there and in the label-inside-dot check of `highlight.spec.ts`. Those two checks now miss changes of 24 or less; since review round 1, issue 9 AC4 also compares computed styles. AC4 then passed 120 of 120, and an added hover effect still failed it.

## Open decisions and deferred findings

| Item | Raised | Decider | State |
|------|--------|---------|-------|
| Screenshot tolerance raised from 2 to 24 | T2, 2026-12-29 | user, at this gate | done |
| Escape in the open list keeps the highlighted scale | design, 2026-12-29 | user, T3 | owner-accepted |

## Coverage notes

- AC2's browser test times until the neck is redrawn and laid out, not until the next painted frame (frame waits reached 415 ms under parallel headless load; the app's update took at most 33 ms).
- Not covered by automation: AC11 left-handed (no control drives it), the look of the open list, Escape in the open list, real screen reader speech.
- AC12 contrast was measured at 1920, 1024, 800, 640, 480, 400 and 360 px.
- At 360 px the label sits beside the control for C major and above it for A minor and C# minor.

## Verification

At 55d4dda, clean tree: lint, typecheck, test (1141 passed), build and test:e2e (250 passed, 26 skipped) all exit=0.

## Status: APPROVED
