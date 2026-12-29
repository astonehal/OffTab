# Issue 13: Testing

## End-to-end coverage

Tests are in `e2e/boxes.spec.ts` unless noted. "Both" means dev server and built app. Names are shortened to `AC<k>` after "issue 13".

| AC | Test | Reachable by the user via | Result |
|----|------|---------------------------|--------|
| 1 | AC1 | View pill in Practice | Pass, both |
| 2 | AC2 AC5 AC7; AC23 | Lower/Higher buttons | Pass, both |
| 3 | AC3; AC3 AC5 (F# minor, Eb major, every offered scale) | Scale picker, buttons | Pass, both |
| 4 | AC4 AC8 AC10 | View, Labels, picker | Pass, both |
| 5 | AC2 AC5 AC7; AC3 AC5 sweeps | Buttons | Pass, both (22 frets) |
| 6 | AC6 (E minor pentatonic); AC2 walk (A, frets 0-3) | Track in E or A | Pass, both |
| 7 | AC2 AC5 AC7; AC15 | Buttons, mouse and keys | Pass, both |
| 8 | AC4 AC8 AC10; AC8 painted neck | View pill | Pass, both |
| 9 | AC9; AC9 AC10 AC14 (scale changed on full neck) | Picker, Library | Pass, both |
| 10 | AC4 AC8 AC10; AC9 AC10 AC14 (360 px) | View pill | Pass, both |
| 11 | AC11; `boxes-bfcache.spec.ts` AC11 AC12 | First visit, reload, Back from another site | Pass, both |
| 12 | AC12; bfcache AC11 AC12 | Top navigation, Library, Back | Pass, both |
| 13 | AC13 | No track, not found, missing or broken sidecar, loading, failed | Pass, both; states reached by stand-in, see Gaps |
| 14 | AC14; AC14 AC20 (scroll after a click); AC9 AC10 AC14 | 360 px window | Pass, both |
| 14, left-handed | AC14 AC17 | **Not reachable** (no handedness control) | Pass, dev only, harness |
| 15 | AC15 at 1024 and 360 px | Keyboard | Pass, both |
| 16 | AC16 | Accessibility tree and live region | Pass, both; speech not checked |
| 17 | AC17 AC20 AC22 | **Not reachable** | Pass, dev only, harness |
| 18 | AC18 (E major and A major at 4 frets) | **Not reachable** (fixed at 22 frets) | Pass, dev only, harness |
| 19 | AC19, 360-1920 px | Window width | Pass, both |
| 20 | AC20 AC21 AC22; AC20 AC22 scrolled; AC20 AC22 column edges | Mouse on the neck | Pass, both |
| 21 | AC20 AC21 AC22; AC21 AC22 full neck; AC21 AC22 no box | Mouse | Pass, both |
| 22 | AC20 AC21 AC22; AC21 AC22 | Mouse, then buttons | Pass, both |
| 23 | AC23 at 1024 and 360 px; AC3 AC5 sweeps | Buttons, clicks | Pass, both |

The audit strengthened tests for clicks at column edges, scrolling after a click and on a scale change, left-handed page scroll and left-handed open-area clicks, and added Back from another site with the back/forward cache on. 31 temporary source mutations were run, each caught by the intended test, and all restored. No product defect was found.

Screenshots at 360, 640 and 1024 px were opened and checked.

## Human verification

2026-12-29: early look (T3) at `65a1393`, "Looks good"; final try-out (T6) at `1cabdd9`, "Looks good". No production file has changed since `1cabdd9`.

## Gaps

- **What a screen reader actually says** is not checked. A track opened already in box mode will probably not announce its position.
- **Left-handed (AC17, part of AC14):** harness stand-in on dev only. The position buttons are not in the harness, so "Higher position means higher frets" is shown only through the box order.
- **Short necks and other fret counts (AC18, AC5):** only the 4-fret picture is checked in a browser. Unavailable buttons and fret counts 1-36 rest on unit tests.
- **AC13 stand-ins:** unusable tracks are reached with `pushState`/`popstate`, and the loading failure by intercepting the request.
- **Other stand-ins:** some steps set `scrollLeft` directly; picture and contrast checks turn off transitions or hide labels.
- **100 ms limits** are measured to updated layout, not to paint.
- **Not mutation-tested:** AC1 "no confirm button" and "no reload", and the selected state in the accessibility tree (AC16).
- **Layout, within AC19:** at 640 px the position row wraps so that "Higher position" sits alone on a second line.

## Verification

`verify.sh` on the clean tree:

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0        (1240 passed, 23 files)
RESULT step=build exit=0
RESULT step=test:e2e exit=0    (367 passed, 41 skipped)
RESULT commit=d35e413 dirty=0
```

Changed specs (`boxes.spec.ts`, `boxes-bfcache.spec.ts`) with `--repeat-each=3` at `d35e413`: 173 passed, 9 skipped (harness tests on the built app), 0 failed, 0 flaky.

## Status: APPROVED
