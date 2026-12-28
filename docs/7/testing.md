# Issue 7: Testing

## End-to-end coverage

The fretboard mapping is pure logic with no browser API and no screen, so there are no new browser
specs. Each criterion is mapped to the unit tests that prove it (`src/lib/theory/fretboard.test.ts`
unless said otherwise; names start `issue 7 AC<k>`). The existing browser tests were run to show
nothing else changed.

| AC | Test | Reachable by the user via | Result |
|----|------|---------------------------|--------|
| 1 | Standard tuning is E2 to E4; drop D moves D2 and E2; string numbers follow a four-string tuning | `npm test` | pass |
| 2 | The exact 12 positions of E | `npm test` | pass |
| 3 | The exact 17 positions of C major over frets 0-3 | `npm test` | pass |
| 4 | The six open strings, E2, E4, and the C3, C4 and C5 shapes | `npm test` | pass |
| 5 | Default frets 0-22; ranges 5-8 and 7-9; first equal to last; fret 36 | `npm test` | pass |
| 6 | C4 matches five positions, C twelve | `npm test` | pass |
| 7 | E#, B#3, Cb4, double sharps and flats at both ends of the neck | `npm test` | pass |
| 8 | Every field of a position; sounding octave; `noteIndex` against G major's degree labels | `npm test` | pass |
| 9 | Shuffled C major gives the same ordered list | `npm test` | pass |
| 10 | C C, C# Db, Db C#, C4 C and C C4 | `npm test` | pass |
| 11 | Empty list and C1, each with a positive control | `npm test` | pass |
| 12 | Frets -1, 1.5, 37 and NaN at either end; reversed range; empty tuning; open note without octave; bad octaves; order of checks | `npm test` | pass |
| 13 | Frozen inputs unchanged and not shared with results; standard tuning and default range frozen | `npm test` | pass |
| 14 | `purity.test.ts` (imports stay in theory) and `tsc -p src/lib/theory` in `npm run typecheck` (no DOM) | `npm test`, `npm run typecheck` | pass |

## Human verification

None needed: nothing visible or audible changed.

## Gaps

- No user action reaches the mapping: nothing in the app imports it yet. Issues #9, #10, #12 and #13
  are expected to use it.

## Verification

Reuses the full clean run of Phase 3: the tree is clean and nothing outside `docs/7` and `.claude`
has changed since that commit.

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0        (18 files, 901 tests passed)
RESULT step=build exit=0
RESULT step=test:e2e exit=0    (168 passed)
RESULT commit=4d8ad32 dirty=0
```

## Status: APPROVED
