# Issue 10: Testing

## End-to-end coverage

Tests are in `e2e/highlight.spec.ts` (H) and `e2e/fretboard.spec.ts` (F); names start `issue 10`.
"App" means the built app and the dev server, reached by opening a track from the Library.
"Harness (stand-in)" means props set directly on the dev server only, so it is not a pass for any
user action.

| AC | Test | Reachable by the user via | Result |
|----|------|---------------------------|--------|
| 1 | H track tests (opened C major / A minor); H `C major over 3 frets is exactly these 17 dots`; H `a 36 fret neck` | App at 22 frets; 3 and 36 frets by harness (stand-in) | Pass |
| 2 | H `dots are painted over the neck`; H `C major over 3 frets` | App | Pass |
| 3 | H `a change of root or scale`; H `opening a track with another key` | Opening another track; changing the scale definition is harness (stand-in) until #11 | Pass |
| 4 | H `every scale is drawn as the mapping engine finds it`: every library scale, roots C, F#, Bb, at 12, 22 and 36 frets, one of the three left-handed | Harness (stand-in) | Pass |
| 5 | H `D# harmonic minor and Gb blues`; H `an opened Bb minor / F# major track`; track tests | App for default scales; D# harmonic minor and Gb blues by harness (stand-in) | Pass |
| 6 | H track tests; H `AC6 AC11`; H `left-handed mirrors` | App (right-handed); left-handed and no scale by harness (stand-in) | Pass |
| 7 | H `left-handed mirrors`; H `a 36 fret neck` | Harness (stand-in); no handedness setting | Pass |
| 8 | H track tests (widths 360-1920); H `every fret count` (1-36); H `a 36 fret neck` | App at 22 frets; other counts by harness (stand-in) | Pass |
| 9 | H `dots are painted over the neck`, including label contrast on painted pixels | App | Pass |
| 10 | H `the root octave is ignored` | Harness (stand-in) | Pass |
| 11 | H `AC6 AC11` | Harness (stand-in) | Pass |
| 12 | H `a scale that cannot be spelled` | Harness (stand-in) | Pass |
| 13 | H track tests; H `a change of root or scale`; H Bb minor / F# major (name) | App | Pass |
| 14 | H track tests; H `opening a track with another key`; H Bb minor / F# major | App | Pass |
| 15 | H track tests; H `opening a track with another key`; H Bb minor / F# major | App | Pass |
| 16 | F `each marked fret has its number`; F `the numbers are painted with 4.5:1`; F `left-handed and other fret counts`, also scrolled half way and to the end | App; left-handed and 1 or 36 frets by harness (stand-in) | Pass |

The assertions added in this phase were each seen to fail against a temporary source change.

Screenshots (real app at 1920 and 360 px; right- and left-handed D# harmonic minor and Gb blues;
36 frets) were opened and checked.

## Human verification

- 2026-12-28, `672a59a`: "This looks good but I think it's difficult to tell which fret it is so
  maybe needs not just the fret markers but numbers above for each fret marker to make it easier to
  distinguish." (led to AC16)
- 2026-12-28, fret numbers (`cd74851`): "The fret numbers look good, carry on"
- 2026-12-29, `b4f0d16`, A major sample and A minor placeholder track: "Looks good"

Only tests have changed since `b4f0d16`.

## Gaps

- Left-handed, other fret counts, other scales, no selection and unspellable scales cannot be
  reached in the app. They are covered by the harness on the dev server only. #11 connects scale
  choice; no issue is named for handedness or fret count.
- Edge, device pixel ratios other than 1 and real screen reader software were not tested.
- Fret 1 dots overlap the nut slightly, about 2 px at 36 frets on a narrow neck. The 1-2 px overlap
  was accepted at T3; 36 frets is not reachable in the app.

## Verification

New and changed specs (`-g "issue 10"`, `--repeat-each=3`): 81 passed, 33 skipped (harness tests in
the built project), 0 failed, 0 flaky.

`verify.sh` on a clean tree:

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0      (1125 passed)
RESULT step=build exit=0
RESULT step=test:e2e exit=0  (212 passed, 26 skipped)
RESULT commit=0eb6a93 dirty=0
```

## Status: APPROVED
