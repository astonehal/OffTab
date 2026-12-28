# Issue 5: Implementation

## Tasks

| ID | Type | Result | Notes |
|----|------|--------|-------|
| T1 | claude-code | done | `src/lib/theory/note.ts`, `note.test.ts` (74 tests); 13cfa9d |
| T2 | claude-code | done | `interval.ts`, `interval.test.ts` (90 tests); 05c79de |
| T3 | claude-code | done | `transpose.ts`, `transpose.test.ts` (85 tests); 6fc8a9a |
| T4 | claude-code | done | `tsconfig.json`, `purity.test.ts`, `package.json` typecheck script; e4665cf |
| T5 | claude-code | done | `hasOctave` in `note.ts`, added by amendment during review; 66341fd |

Each of T1-T3 was seen to fail by assertion against a stub. T4 is a guard, so it was proven with
temporary violations (a `document` use, an `HTMLElement` type, several forms of React import), all
removed before the commit.

Differences from the design, none changing behaviour in the requirements:

- `src/lib/theory/tsconfig.json` also sets `"jsx": "preserve"`. Without it the inherited React
  setting loaded empty DOM interface declarations, and `HTMLElement` type-checked.
- `note.ts` also exports `LETTERS`, `NATURAL_PCS`, `success` and `failure` for the other two
  files.
- Error `value` for cases the design left open: the interval object (invalid hand-built
  interval), `{ note, interval }` (accidental limit), `[from, to]` (mixed octaves), and the
  interval, shift or `[from, to]` (result too large to count).
- The purity test reads imports with TypeScript's `ts.preProcessFile`.

## Blockers encountered

None.

## Open decisions and deferred findings

| Item | Raised | Decider | State |
|------|--------|---------|-------|

## Verification

`verify.sh` at e4665cf, clean tree. Unit: 759 passed. Browser: 168 passed, 12 skipped.

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0
RESULT step=build exit=0
RESULT step=test:e2e exit=0
RESULT commit=e4665cf dirty=0
```

## Status: APPROVED
