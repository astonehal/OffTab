# Issue 9: Implementation

## Tasks

| ID | Type | Result | Notes |
|----|------|--------|-------|
| T1 | claude-code | done | `fretboardLayout.ts` and tests; `HIGHEST_FRET` exported. Commit `a8b5bda` |
| T2 | claude-code | done | `Fretboard.tsx` and tests, Practice view, `app.css`. Commit `a930f02` |
| T3 | human | done | User looked at the neck, 2026-12-28: "Yes this looks good" |
| T4 | claude-code | done | `e2e/fretboard.spec.ts`, `e2e/fretboardHarness.tsx`; each guard proven by a temporary violation. Commit `10e9e97` |
| T5 | claude-code | done | README mentions the fretboard. Documentation only, no failing test. Commit `b476232` |
| T6 | human | done | User's free try-out, 2026-12-28: "All looks good" |

## Blockers encountered

- The T4 tests showed the page scrolling sideways by 21 px at a 360 px window, also on views with no neck. The cause was the header navigation, against AC6. Fixed in `b652e95`: below 27rem (432 px) the nav links have less side padding and icon gap. Not in the design; the user was told before the T6 try-out.

## Notes

- AC4's browser test compares screenshots with a tolerance of 2 steps in 255: after a click, Chromium redrew some pixels of the narrow scroll box that differed by 1.
- AC3 measures line thickness from computed stroke width and screen transform, not from pixels.
- Not checked: Edge in the automated tests, device pixel ratios other than 1, viewports narrower than 360 px.

## Open decisions and deferred findings

| Item | Raised | Decider | State |
|------|--------|---------|-------|
| None | | | |

## Verification

`verify.sh` on a clean tree at `b476232`:

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0        (1048 passed)
RESULT step=build exit=0
RESULT step=test:e2e exit=0    (185 passed, 15 skipped)
RESULT commit=b476232 dirty=0
```

## Status: APPROVED
