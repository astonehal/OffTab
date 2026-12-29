# Issue 10: Retrospective

## Blockers and lessons

- No blockers. Every gate was approved first time and review found nothing.
- The early look at T3 paid off: the user asked for fret numbers, which nobody had proposed. The
  amendment rule handled it (AC16, T7) before the browser tests were written.
- Seeing each clause fail on a wrong result exposed a browser test (AC8) that passed with scrolling
  broken.
- One-off: a draft criterion said B# Major cannot be spelled. The main thread caught it before the
  draft was committed and changed it to B## Major.
- One-off: an implementer reported a server on port 5173 and left it alone. The port was free when
  checked later; whose server it was is not recorded.

## Proposed skill changes

| # | File | Change | Rationale | Disposition |
|---|------|--------|-----------|-------------|
| 1 | `references/project.md`, "Fretboard view" row | "at least 640 px wide then scrolls sideways" becomes "at least 640 px wide (above 23 frets, 26 px x (frets + 1); issue #10), then scrolls sideways" | The row is out of date, and #11 to #13 will read it | Applied (user, 2026-12-29) |

No process rule needs to change.

## Skill changes applied

- `references/project.md`: the "Fretboard view" decision gives the neck's minimum width above 23 frets.

## Status: APPROVED
