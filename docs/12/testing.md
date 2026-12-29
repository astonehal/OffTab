# Issue 12: Testing

## End-to-end coverage

All test names start `issue 12`. "Both" means the dev server and the built app. Specs: `e2e/labels.spec.ts`, `e2e/labels-bfcache.spec.ts`.

| AC | Test | Reachable by the user via | Result |
|----|------|---------------------------|--------|
| 1 | `AC1: switching relabels the <C Major, C Blues, A Minor pentatonic> dots within 100 ms ...` | Library, track, Scale, click the toggle | Pass, both |
| 2 | `AC2: degrees on the <A minor, C major, Eb major> track ...`; `AC2: every scale offered on the <D# minor, Gb major> track reads its own degrees` | Track, Degrees, Scale | Pass, both |
| 3 | `AC3: the chosen labels stay across other scales and tracks of other keys` | Scale, Library, other track | Pass, both |
| 4 | `AC4: an opened track keeps both kinds of label legible from 360 to 1920 px` | Track, Scale, toggle, resize | Pass, both |
| 4 | `AC4: <right, left>-handed <degrees, names> stay legible in their dots at <1, 22, 36> frets` | **Stand-in:** harness draws the fretboard; no control sets fret count or handedness | Pass, dev only |
| 5 | `AC5: a first visit and a reload show note names` | Track, Degrees, reload | Pass, both |
| 5 | `AC5: Back from another site shows the neck and the toggle agreeing, as left` | Track, Degrees, another site, Back (cache on) | Pass, both |
| 6 | `AC6: degrees stay on after leaving Practice and after states with no usable track` | Top bar; Back/Forward to no track; sidecar or mp3 changed on disk; failed request then Try again; another track | Pass, both |
| 7 | `AC7: a group "Labels" of two options ...`; `AC7: the toggle sits above the neck beside the picker, fits and reads from 360 to 1920 px` | Track, click, hover, resize | Pass, both |
| 8 | `AC8: no toggle without a usable track, only the message for the state` | Address for none, not found, missing and broken; held and aborted request | Pass, both |
| 9 | `AC9: Tab reaches the toggle, arrows switch it and focus stays with a visible outline` | Keyboard only | Pass, both |
| 10 | `AC10: assistive technology meets "Labels", the checked option and the <A Minor pentatonic, C Major> neck` | Chromium accessibility tree | Pass, both |
| 11 | `AC11: switching leaves a scrolled neck where it was, by click and by keyboard`; `AC11: neither part nor the neck moves when switching, from 360 to 1920 px` | Narrow window, scroll, click or arrows | Pass, both |

Temporary faults planted in `src` (all restored) were seen to fail the tests for AC2, AC4, AC5 (back), AC6, AC7, AC8, AC9, AC10 and AC11, on top of those planted when the specs were written. For AC1, AC3, AC5's reload and AC4's mirroring and contrast, no new fault was planted in this phase; they were seen failing in Phase 3.

`playwright test labels --repeat-each=3`: 162 passed, 36 skipped (harness tests on the built app), no failures or flakes. After that run, only six repeated `goBack` lines became a loop; the full run below includes it.

Screenshots of the built app were opened: the toggle at 360, 640 and 1920 px, the degrees neck at 1024 px, note names (with `C##`) at 360 px, and the focus ring.

## Human verification

T2, 2026-12-29, at `b9fbe53`: "Looks good". T4, 2026-12-29, at `61842dc`: "Looks good". `src` has not changed since `b9fbe53`.

## Gaps

- AC1's 100 ms is measured to the DOM update and layout, not the painted frame.
- AC4 is sampled at 1, 22 and 36 frets and at 360, 1024 and 1920 px, not every value. Fret counts other than 22 and left-handed necks are tested on the dev server only.
- AC10 is checked in Chromium's accessibility tree; no real screen reader was listened to.
- The Back-from-another-site test runs in Playwright's Chromium with the back/forward cache turned back on, not in the user's Chrome. On the dev server it ignores one console error: Vite's reload connection closing as the page enters the cache.
- Locrian is in no key's list, so its degrees are covered by unit tests only.

## Verification

At `6acc45b`, clean tree:

- `RESULT step=lint exit=0`
- `RESULT step=typecheck exit=0`
- `RESULT step=test exit=0` (1179 passed)
- `RESULT step=build exit=0`
- `RESULT step=test:e2e exit=0` (310 passed, 38 skipped)

## Status: APPROVED
