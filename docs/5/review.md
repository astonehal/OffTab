# Issue 5: Code Review

## Review rounds

The reviewer found AC1-AC15 met and no wrong musical result: 460,872 comparisons against its own
reference in round 1, with 0 mismatches.

### Round 1
Reviewer model: opus  |  Commit: 7ee62d0

| Finding | Severity | Outcome | Verified by |
|---------|----------|---------|-------------|
| Both AC15 guards skipped `.tsx` files and subfolders, and allowed `./../../` imports | low | fixed, ca4a03a | tests and temporary probes; the widened file search has no test of its own |
| `transposeSemitones` kept extra properties of the input for multiples of 12 (defensive: no caller reaches it) | low | fixed, 2f53f63 | tests |
| No typed way from `parseNote` to `OctaveNote` | low | fixed, 66341fd (`hasOctave`; user chose "Add it now", design amended) | tests |

### Round 2
Reviewer model: opus  |  Commits: ca4a03a, 2f53f63, 66341fd

| Finding | Severity | Outcome | Verified by |
|---------|----------|---------|-------------|
| A `.tsx` source could use React through JSX and pass both guards | low | fixed, e9ca08f | test and temporary probe |
| `design.md` and `testing.md` lagged behind the round 1 fixes | docs | fixed with this file | reading |

### Round 3
Reviewer model: opus  |  Commit: e9ca08f

No findings (by code reading).

## Final state

Clean. Two things for later issues, neither a defect:

- `transpose` takes its direction from its own argument, not from a measured interval. A caller
  moving a note by the result of `intervalBetween` must pass `direction` (as designed).
- The guards stop accidents, not deliberate tricks such as `declare const document`.

## Verification

789 unit tests passed. Browser: 168 passed, 12 skipped.

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0
RESULT step=build exit=0
RESULT step=test:e2e exit=0
RESULT commit=e9ca08f dirty=0
```

## Status: APPROVED
