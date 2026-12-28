# Issue 5: Testing

## End-to-end coverage

The theory engine is pure logic with no browser API and no screen, so there are no new browser
specs. Each criterion is mapped to the unit tests that prove it (`src/lib/theory/`, names start
`issue 5 AC<k>`). The existing browser tests were run to show nothing else changed.

Tests added by the code review fixes (see `review.md`) are included below.

| AC | Test | Reachable by the user via | Result |
|----|------|---------------------------|--------|
| 1 | `note.test.ts`: round trip of C, F#, Bb, F##, Bbb; each enharmonic pair; C# and D; spelling | `npm test` | pass |
| 2 | `transpose.test.ts` (semitone and interval shifts, subtraction); `interval.test.ts` (C to E is M3, under AC7) | `npm test` | pass |
| 3 | `transpose.test.ts`: single notes up and down with octaves; the C4, E4, G4 list; results carry no extra properties | `npm test` | pass |
| 4 | Wraparound, B# and Cb, double sharps and flats, accidental limit and empty list in `transpose.test.ts` and `interval.test.ts` | `npm test` | pass |
| 5 | `transpose.test.ts`: the four examples | `npm test` | pass |
| 6 | `transpose.test.ts`: D# major set; a root with an octave; empty set | `npm test` | pass |
| 7 | `interval.test.ts`: every example; round trip in `transpose.test.ts` | `npm test` | pass |
| 8 | `interval.test.ts`: both directions and spans over an octave; round trip | `npm test` | pass |
| 9 | `note.test.ts`: MIDI values both ways; enharmonic by pitch with octaves; `hasOctave` | `npm test` | pass |
| 10 | `transpose.test.ts`: kept spelling at 0 and multiples of 12; sharp and flat choice | `npm test` | pass |
| 11 | `transpose.test.ts`: order, duplicates, input unchanged; empty list under AC4 | `npm test` | pass |
| 12 | Bad note texts, interval texts, numbers and hand-built values in all three test files | `npm test` | pass |
| 13 | `transpose.test.ts`: G## up A1 alone, in a list and in an interval set | `npm test` | pass |
| 14 | `note.test.ts`: all 17 sidecar tonics | `npm test` | pass |
| 15 | `purity.test.ts` (imports stay in theory, no `.tsx`, compiler covers subfolders) and `tsc -p src/lib/theory` in `npm run typecheck` (no DOM) | `npm test`, `npm run typecheck` | pass |

## Human verification

None needed: nothing visible or audible changed.

## Gaps

- No user action reaches the engine: nothing in the app imports it yet, so it is not in the built
  app. Issues #6, #7 and #10 will connect it.

## Verification

759 unit tests passed (250 of them for the theory engine). Browser: 168 passed, 12 skipped.

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0
RESULT step=build exit=0
RESULT step=test:e2e exit=0
RESULT commit=b967cd2 dirty=0
```

## Status: APPROVED
