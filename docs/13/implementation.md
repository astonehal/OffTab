# Issue 13: Implementation

## Tasks

| ID | Type | Result | Notes |
|----|------|--------|-------|
| T1 | claude-code | done | Box, click and span functions in `src/lib/`. 19 box and 13 layout tests seen to fail first. `1437413` |
| T2 | claude-code | done | View toggle, faded dots, position controls, state. 16 tests seen to fail first. CSS classes `label-toggle`/`label-options` renamed to `pill-toggle`/`pill-options`. `65a1393` |
| T3 | human | done | 2026-12-29, at `65a1393`: "Looks good" |
| T4 | claude-code | done | Click to choose a box, pointer cursor, sideways scroll. `c0cf066` |
| T5 | claude-code | done | `e2e/boxes.spec.ts`. `5133948`. Stand-ins and clauses not seen to fail are listed below |
| T7 | claude-code | done | CAGED shape letter (AC23, amendment); status `min-width` 14rem to 16rem. `5890bcf` |
| T8 | claude-code | done | 200-track timing test runs alone, limit unchanged (amendment). `1cabdd9` |
| T6 | human | done | 2026-12-29, at `1cabdd9`, asked about the whole try-out after the shape letter: "Looks good" |

**T5 stand-ins**

- AC17, the left-handed part of AC14 and AC18 use the fretboard harness, dev server only. Box props are wired inside the page.
- AC18 "both buttons unavailable" and buttons at other fret counts have unit tests only; no user action reaches them.
- AC13 reaches unusable tracks with `pushState` and `popstate`, and intercepts the request to make loading fail.
- Two steps set `scrollLeft` directly. Picture and contrast checks turn off transitions or hide labels.
- The 100 ms limit is measured to updated layout, not to paint.

**T5 clauses not seen to fail on a plausible wrong result**

- Built app: no mutation was run against it.
- AC1 "no confirm button", "no reload". AC3/AC5 anchors that are not scale notes. AC7 focus (caught by the AC15 test).
- AC9 "box mode stays on". AC12 "opens another track". AC13 none selected, loading, failed, not found.
- AC14 scroll on scale change, track open or return; "page does not scroll" in the left-handed test.
- AC15 Enter and Space. AC16 button names and selected state in the accessibility tree. AC17 "Higher means higher frets".
- AC19 overlap and cut-off checks, neck unmoved after a click. AC21 "current box" (failed at the pointer check first).

## Blockers encountered

- "issue 12 AC1" (`labels.spec`) and "issue 9 AC4" (`fretboard.spec`) failed intermittently on one anti-aliased pixel. Both now wait for two agreeing screenshots; the tolerance is unchanged (`49b5335`, `ddb230c`). A change that shows in only one screenshot would now be missed. Why Chromium draws the pixel two ways is not known.
- "issue 4: 200 tracks within 2 seconds" failed under parallel load (2076-2529 ms). Fixed by T8.

## Open decisions and deferred findings

| Item | Raised | Decider | State |
|------|--------|---------|-------|
| Position numbers against CAGED shapes | T6, 2026-12-29 | user | done: numbers kept, shape letter added (T7) |
| 200-track timing test under load | T5, 2026-12-29 | user | done: runs on its own (T8) |

What a screen reader speaks on a box change is not checked by any test.

## Verification

`verify.sh` on a clean tree at `1cabdd9`:

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0        (1240 passed, 23 files)
RESULT step=build exit=0
RESULT step=test:e2e exit=0    (359 passed, 41 skipped)
RESULT commit=1cabdd9 dirty=0
```

## Status: APPROVED
