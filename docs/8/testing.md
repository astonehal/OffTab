# Issue 8: Testing

## End-to-end coverage

The key filter is pure logic with no browser API and no screen, so there are no new browser specs.
Each criterion is mapped to the tests that prove it (`src/lib/theory/key.test.ts` unless said
otherwise; names start `issue 8 AC<k>`). The existing browser tests were run to show that moving
the key definitions changed nothing else.

| AC | Test | Reachable by the user via | Result |
|----|------|---------------------------|--------|
| 1 | Every library scale against the written-out table, for C major and A minor | `npm test` | pass |
| 2 | All 34 keys: diatonic exactly when every note is in the key's own scale | `npm test` | pass |
| 3 | The full results for C major and A minor | `npm test` | pass |
| 4 | Scales, marks and order for one major and one minor key | `npm test` | pass |
| 5 | The same full ordered lists | `npm test` | pass |
| 6 | All 34 keys succeed, give the mode's list and spell every returned scale | `npm test` | pass |
| 7 | A B flat minor root stays B flat with no octave; entries hold the library objects | `npm test` | pass |
| 8 | Missing key, tonic or mode; unknown spellings and modes; non-strings; an object that cannot become text | `npm test` | pass |
| 9 | A frozen key and the library are unchanged; emptying a result does not affect the next | `npm test` | pass |
| 10 | `purity.test.ts` (imports stay in theory) and `tsc -p src/lib/theory` in `npm run typecheck` (no DOM) | `npm test`, `npm run typecheck` | pass |

## Human verification

None needed: nothing visible or audible changed.

## Gaps

- No user action reaches the filter: nothing in the app imports it yet. Issue #11 (scale picker) is
  expected to use it.

## Verification

Reuses the full clean run of Phase 3: the tree is clean and nothing outside `docs/8` and `.claude`
has changed since that commit.

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0        (19 files, 990 tests passed)
RESULT step=build exit=0
RESULT step=test:e2e exit=0    (168 passed, 12 skipped)
RESULT commit=f03c543 dirty=0
```

## Status: APPROVED
