# Issue 8: Implementation

## Tasks

| ID | Type | Result | Notes |
|----|------|--------|-------|
| T1 | claude-code | done | `scalesForKey` in `src/lib/theory/key.ts`, 89 tests in `key.test.ts`; key definitions moved from `sidecar.ts`; `invalid-key` error kind; `key.ts` added to the purity test list. Commit f03c543. Tests failed by assertion against a stub first (88 of 89); the purity guard was proven with a temporary violation. |

## Blockers encountered

None.

## Open decisions and deferred findings

None.

## Verification

`verify.sh` on f03c543, clean tree:

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0        (19 files, 990 tests passed)
RESULT step=build exit=0
RESULT step=test:e2e exit=0    (168 passed, 12 skipped)
RESULT commit=f03c543 dirty=0
```

## Status: APPROVED
