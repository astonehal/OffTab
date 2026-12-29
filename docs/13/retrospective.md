# Issue 13: Retrospective

## Blockers and lessons

- No phase was blocked, and review found no code defect. Requirements were gated twice, because the user wanted faded notes and click-to-select. The "approval that also asks for changes" rule handled it.
- **A music term was approved without its mapping being shown.** The requirements said "CAGED positions" but numbered them from the root on string 6. Only at the final try-out did the user ask why position 1 was not the C shape. That led to AC23 and T7 after the browser tests were written.
- **The README went stale over three issues.** The designs for #9 and #10 had a README task; those for #11, #12 and #13 did not. Until the #13 review, it still said another scale could not be chosen. The fix then cost another full `verify.sh` and a second review round.
- **The same screenshot flake was fixed twice.** `49b5335` fixed it in `labels.spec`; `fretboard.spec` got the same fix separately (`ddb230c`). Issue #11 also had a flaky screenshot comparison.
- **A time limit failed under parallel load again** (#11, now #13). The new `@alone` tag solves it, but the skill does not mention it.
- **Phase 4 strengthened the Phase 3 browser spec again**, as in #9 to #12. The #12 rule helped: the T5 notes had already listed two of the gaps it closed. Clicks at column edges were not listed.
- One-off: the dev server was killed when the machine ran low on memory, so the user was asked to run it.

## Proposed skill changes

Paths are inside `.claude/skills/react-issue-sdlc/`. No approval gate is added or removed.

| # | File | Change | Rationale | Disposition |
|---|------|--------|-----------|-------------|
| 1 | `references/phase2-design.md`, Design rules | Add: "A change a user can see gets a README task, or the design says why `README.md` stays true." | Missed in #11, #12 and #13 | applied |
| 2 | `references/phase1-requirements.md`, Notes | Add: "Where the app numbers, names or orders something musicians already have a convention for (positions, chord degrees, modes), show the mapping to that convention in the gate question, with one example." | Caused a late amendment in #13; chord features will meet the same risk | applied |
| 3 | `references/phase3-implementation.md`, Fix rules | "A new condition on a gate or state: apply it" becomes "A new condition on a gate or state, or a fix for a flaky test: apply it" | The second spec was fixed only after it failed too | applied |
| 4 | `references/phase4-testing.md`, Browser facts | Add: tag a test `@alone` if other tests' load can break its time limit; take each screenshot being compared until two in a row agree, because Chromium now and then draws an edge pixel differently | Both kinds of flake occurred in #11 and #13 | applied |

Considered and not proposed: excluding `README.md` from the `verify.sh` reuse rule (lint checks its formatting); another rule about weak browser tests (Phase 3 already requires each clause to be seen failing); shortening the Phase 3 browser task (one issue's timing does not show which checks could go).

Not checked: `e2e/highlight.spec.ts`, `e2e/labels.spec.ts` and `e2e/boxes.spec.ts` still have some single before-and-after screenshot comparisons that have not failed here.

## Skill changes applied

All four, approved by the user on 2026-12-29: `phase2-design.md` (README task), `phase1-requirements.md` (show the mapping to musical conventions), `phase3-implementation.md` (flaky-test fixes apply to siblings), `phase4-testing.md` (`@alone`, settled screenshots).

## Status: APPROVED
