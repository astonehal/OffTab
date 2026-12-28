# Issue 9: Testing

## End-to-end coverage

Specs are in `e2e/fretboard.spec.ts`. They run in `chromium-dev` and `chromium-built` unless marked "harness". Harness tests run in `chromium-dev` only and mount the component inside the Practice panel with `e2e/fretboardHarness.tsx`. They are a stand-in, not a pass for a user action.

Short names used below:

- **Default**: `issue 9 AC1 AC2 AC3 AC9: the default neck is a right-handed SVG that keeps its shapes at every width, without a reload`
- **Left**: `issue 9 AC6 AC2: a left-handed neck is mirrored and starts scrolled to its nut`
- **Counts**: `issue 9 AC2 AC7: 1, 12, 24 and 36 frets draw that many wires, with dots up to the last`

| AC | Test | Reachable by the user via | Result |
|----|------|---------------------------|--------|
| 1 | Default | Opening a track | Pass |
| 2 | Default (neither prop given); Left; Counts (12 frets, both props) | Default: opening a track. Left-handed and 12 frets: **harness only** | Pass |
| 3 | Default (1920, 1024, 800, 640, 360 and back to 1920) | Opening a track and resizing the window | Pass |
| 4 | `issue 9 AC4: clicking and hovering change nothing, and there are no controls or names` | Mouse on the neck of an opened track, at 1024 and 360 | Pass |
| 5 | `issue 9 AC5: the fretboard is below the key and tempo of an opened track` | Clicking the track in the Library | Pass |
| 5 | `issue 9 AC5: no fretboard without an opened track` | Addresses for no track, a gone file, a bad sidecar and no sidecar. Loading and failed request: **stand-in**, the request is held and then aborted. "Try again" is clicked | Pass |
| 6 | `issue 9 AC6: a narrow neck scrolls in its own box, from the nut, also by keyboard`; Left | 360 px window, Tab and arrow keys. Left-handed: **harness only** | Pass |
| 7 | Counts (1, 24, 36 at 640 and 1024) | **Harness only** | Pass |
| 8 | `issue 9 AC8: a bad fret count shows a message, and the view still works` (37, 0, -1, 1.5) | **Harness only** | Pass |
| 9 | Default; Left | Opening a track. Left-handed: **harness only** | Pass |
| 10 | `issue 9 AC10: a screen reader meets one named image, which takes no focus`; Left (left-handed name) | Tab on an opened track. The screen reader is represented by Chromium's accessibility tree | Pass |
| 11 | `issue 9 AC11: strings, wires, nut and dots stand out 3:1 from the neck` (computed colours and screenshot pixels) | Opening a track | Pass |

The fretboard spec with `--repeat-each=3`: 51 passed, 9 skipped (the 3 harness tests in `chromium-built`).

Four tests from T4 passed with wrong behaviour and were tightened in `ac1219b`: a string as thin as its neighbour, a mirrored default neck, a wire width that changed with the window, and strings faded by a CSS filter. No product defect was found.

## Human verification

- 2026-12-28, short look at the neck (T3), on `a930f02`: "Yes this looks good"
- 2026-12-28, free try-out (T6), on `b476232`: "All looks good"

The app code has not changed since `b476232`.

## Gaps

- Left-handed, other fret counts and invalid counts cannot be reached in the app, which has no control for them.
- AC8, "the rest of the view still works": the harness uses its own React root, so it does not show that a bad count inside the app's own tree is harmless. The component returns a message rather than throwing, and the Practice view never passes a count.
- A real screen reader's speech was not tested.
- The look of a visible Windows scrollbar was not checked by automation.
- Scrolling by mouse wheel, trackpad or scrollbar drag is not automated; only keyboard scrolling is.
- Edge, device pixel ratios other than 1 and viewports below 360 px were not tested.

## Verification

`verify.sh` on a clean tree at `ac1219b`:

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0        (1048 passed)
RESULT step=build exit=0
RESULT step=test:e2e exit=0    (185 passed, 15 skipped)
RESULT commit=ac1219b dirty=0
```

## Status: APPROVED
