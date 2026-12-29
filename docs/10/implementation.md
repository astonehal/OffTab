# Issue 10: Implementation

## Tasks

| ID | Type | Result | Notes |
|----|------|--------|-------|
| T1 | claude-code | done | `highlightScale` and the open-string layout, with unit tests; `1b9fd4a` |
| T2 | claude-code | done | Dots, labels, accessible name, spelling message, Practice "Scale:" line; repaired issue 9 tests; `672a59a` |
| T3 | human | done | 2026-12-28, tried `672a59a`: "This looks good but I think it's difficult to tell which fret it is so maybe needs not just the fret markers but numbers above for each fret marker to make it easier to distinguish." Led to AC16 and T7. |
| T7 | claude-code | done | Fret numbers above marked frets; `cd74851`. Second look, 2026-12-28: "The fret numbers look good, carry on" |
| T4 | claude-code | done | `e2e/highlight.spec.ts`, harness takes `selection`; each clause seen failing against a temporary source change (AC4 is covered by unit tests, AC16 by `e2e/fretboard.spec.ts`); `ec0cf7a` |
| T5 | claude-code | done | README, documentation only; `b4f0d16` |
| T6 | human | done | 2026-12-29, tried `b4f0d16` with the A major sample and an A minor placeholder track: "Looks good" |

## Blockers encountered

None.

## Open decisions and deferred findings

| Item | Raised | Decider | State |
|------|--------|---------|-------|
| A fret 1 dot overlaps the nut by about 1-2 px (calculated) | T2 | user | owner-accepted: asked at T3, no change requested |
| Fret numbers asked for | T3 | user | done (AC16, T7) |

## Verification

`verify.sh` on a clean tree:

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0      (1125 passed)
RESULT step=build exit=0
RESULT step=test:e2e exit=0  (206 passed, 24 skipped)
RESULT commit=b4f0d16 dirty=0
```

## Status: APPROVED
