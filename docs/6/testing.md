# Issue 6: Testing

## End-to-end coverage

The scale library is pure logic with no browser API and no screen, so there are no new browser
specs. Each criterion is mapped to the unit tests that prove it (`src/lib/theory/scale.test.ts`
unless said otherwise; names start `issue 6 AC<k>`). The existing browser tests were run to show
nothing else changed.

| AC | Test | Reachable by the user via | Result |
|----|------|---------------------------|--------|
| 1 | A definition made in the test gives its own notes; bad interval text fails. "No logic specific to one scale" is by reading `scale.ts`: `scaleNotes` uses only `intervals` | `npm test` | pass |
| 2 | The seven root and scale examples | `npm test` | pass |
| 3 | The six mode examples | `npm test` | pass |
| 4 | Name and degree labels of all 12; one note per label; each label agrees with its interval | `npm test` | pass |
| 5 | F major, F# melodic minor, G# harmonic minor, Eb blues, D# major | `npm test` | pass |
| 6 | 12 unique lowercase identifiers in order; lookup of each | `npm test` | pass |
| 7 | All 204 tonic and scale combinations | `npm test` | pass |
| 8 | A3 minor pentatonic; a root without an octave; every scale on every tonic rises and stops short of the octave | `npm test` | pass |
| 9 | G## major fails with no value | `npm test` | pass |
| 10 | Unknown identifiers `nope`, `Major` and empty; octaves 1.5 and NaN | `npm test` | pass |
| 11 | Root and definitions unchanged after generating; list, entries and arrays frozen | `npm test` | pass |
| 12 | `purity.test.ts` (imports stay in theory) and `tsc -p src/lib/theory` in `npm run typecheck` (no DOM) | `npm test`, `npm run typecheck` | pass |

## Human verification

None needed: nothing visible or audible changed.

## Gaps

- No user action reaches the scale library: nothing in the app imports it yet, so it is not in the
  built app. Issues #10 and #11 will connect it.

## Verification

847 unit tests passed (338 of them for the theory engine). Browser: 168 passed, 12 skipped.

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0
RESULT step=build exit=0
RESULT step=test:e2e exit=0
RESULT commit=42265f2 dirty=0
```

## Status: APPROVED
