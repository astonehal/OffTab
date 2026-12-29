# Issue 11: Testing

## End-to-end coverage

All in `e2e/picker.spec.ts`, against the dev server and the built app. Test names start `issue 11 AC<k>:`.

| AC | Test | Reachable by the user via | Result |
|----|------|---------------------------|--------|
| 1 | a C major / A minor / Eb major track offers exactly its key's scales | Library, the track, the Scale dropdown | pass |
| 2 | on a C major / A minor track each choice redraws the neck within 100 ms | the dropdown | pass |
| 3 | a C major / A minor / Eb major track opens with its default selected and shown | opening a track | pass |
| 4 | with no track selected there is no picker, only the message and link | `/practice` | pass |
| 5 | no picker while loading or after a failure, and Try again brings it; a missing track or a bad sidecar shows its message and no picker | Practice, Try again (states forced by a blocked request and fixture files) | pass |
| 6 | a track opened from the Library starts at its own default; Back and Forward never show the previous choice | Library link, Back, Forward (`history.go` stands in for the Back button's menu) | pass |
| 7 | the default returns after a reload or leaving Practice; an edited sidecar key gives the new list and default | reload, top bar, editing the sidecar | pass |
| 8 | a C major / A minor / Eb major track's options are Diatonic then Idiomatic | the dropdown (read from the DOM) | pass |
| 9 | the picker is reached and used with the keyboard alone | Tab, arrows, Home, End, Space, Enter, Alt+Down (the test loads the Practice address directly) | pass |
| 10 | assistive technology meets "Scale", its value, its groups and the neck | Chromium's accessibility tree, a stand-in for a screen reader | pass (speech not automated) |
| 11 | changing scale leaves a scrolled neck where it was | 360 px, scroll the neck (set by script), change scale by keys | pass |
| 12 | the labelled picker fits, whole and readable, from 360 to 1920 px | resizing the window | pass |

The audit closed two gaps (0ea685d), each shown by a temporary source mutation that the old tests passed: an accidental tonic losing its accidental in the options (AC1, Eb major added), and the previous choice flashing before a late reset (AC6).

No product defect was found.

## Human verification

2026-12-29, on 55d4dda, steps T3 in `design.md`: "All looks good". Only test files have changed since.

## Gaps

- Back from another site keeps the choice (amended AC7). Not asserted, because Playwright turns the back/forward cache off.
- What a real screen reader speaks, including group names (AC10).
- The look of the open list, which page screenshots do not include.
- Escape in the open list (accepted at the try-out).
- Left-handed scroll position (AC11): no control switches orientation.
- Type-ahead and PageUp/PageDown (AC9): the browser's own behaviour, seen only on the design probe page.
- AC2 times until the neck is redrawn and laid out, not until the next painted frame.
- AC12 samples 1920, 1024, 800, 640, 480, 400 and 360 px.

## Verification

At 0ea685d, clean tree: lint, typecheck, test (1141 passed), build and test:e2e (256 passed, 26 skipped) all exit=0. `picker.spec.ts --repeat-each=3`: 132 passed (tester's run).

## Status: APPROVED
