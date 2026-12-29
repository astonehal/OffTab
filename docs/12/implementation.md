# Issue 12: Implementation

## Tasks

| ID | Type | Result | Notes |
|----|------|--------|-------|
| T1 | claude-code | done | `b9fbe53`. `noteLabels`, the `labelMode` prop, `LabelToggle`, mode state in `App`, unit tests. 34 new tests failed first; the AC8 cases were proven by a temporary violation |
| T2 | human | done | 2026-12-29, at `b9fbe53`: "Looks good" |
| T3 | claude-code | done | `61842dc`, `e2e/labels.spec.ts`. No app fault found |
| T4 | human | done | 2026-12-29, at `61842dc`: "Looks good" |

## Blockers encountered

None.

## Open decisions and deferred findings

| Item | Raised | Decider | State |
|------|--------|---------|-------|
| The design's bare-radio prototype wrapped at 640 px; the built pill still fits beside the picker there and wraps at 400 and 360 px. This matches "own line when both do not fit"; the user was told at T2. Correction (testing, 2026-12-29): the width depends on the scale name; with "C# Natural minor (Aeolian)" it wraps at 640 px too | T1, 2026-12-29 | user | done |
| Removing `direction: ltr` from `.fretboard` did not reorder `#4` in this Chromium, so AC4's order check was proven with a forced right-to-left override instead. The rule is unchanged | T3, 2026-12-29 | none needed | done |
| AC1's 100 ms is measured from click to DOM update and layout, not to the painted frame, as for issue 11 | T3, 2026-12-29 | none needed | done |

## Verification

At `61842dc`, clean tree:

- `RESULT step=lint exit=0`
- `RESULT step=typecheck exit=0`
- `RESULT step=test exit=0` (1179 passed)
- `RESULT step=build exit=0`
- `RESULT step=test:e2e exit=0` (294 passed, 32 skipped)

## Status: APPROVED
