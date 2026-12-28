# Issue 9: Retrospective

## Blockers and lessons

- No phase was blocked. Every gate was approved first time, there were no user corrections, and the review had no findings.
- **The browser tests written in Phase 3 were weaker than reported.** T4 said each guard was proven by a temporary violation, yet Phase 4 found four tests that passed with wrong behaviour (fixed in `ac1219b`). The rule to test each clause of an AC is in the Phase 4 reference, which the implementer is not told to read.
- **A page-level claim was checked on a mock.** The design reported no sideways page scroll at 360 px. The real app already scrolled 21 px there because of the header navigation. T4 found it; fixed in `b652e95`.
- **The commit the user tried was not recorded** in `implementation.md`, though Phase 4 asks for it.
- **Human-task setup had no clear owner.** The design gave the user setup commands; the main thread did the setup itself, and the user only had to look and try.
- Worked well: the early look before the browser tests, and the independent Phase 4 audit.

## Proposed skill changes

Paths are inside `.claude/skills/react-issue-sdlc/`.

| # | File | Change | Rationale | Disposition |
|---|------|--------|-----------|-------------|
| 1 | `references/phase3-implementation.md`, TDD contract step 5 | Append: "A Playwright spec written in this phase also follows "Browser facts" and "Coverage principle" in `phase4-testing.md`: see each clause of the AC fail on a plausible wrong result (mirrored, reordered, wrong size), not only on a missing one." | Four weak tests in #9 | applied |
| 2 | `references/phase4-testing.md`, Procedure step 2 | Replace "It writes Playwright specs in `e2e/` driving the UI as a user would, runs them, and reports per AC." with "It audits any spec Phase 3 wrote, looking for wrong behaviour each AC clause's test would still pass, then strengthens or adds specs in `e2e/` driving the UI as a user would, runs them, and reports per AC." | Makes the audit that found the weak tests a rule | applied |
| 3 | `references/phase2-design.md`, Design rules, first bullet | Append: "A claim about the whole page (such as no sideways scroll) is checked in the running app at the stated widths, not in a mock." | #10 to #13 are also fretboard UI | applied |
| 4 | `references/phase3-implementation.md`, template Tasks table | Add a row under T1: "\| T2 \| human \| done \| date, commit tried, the user's words \|" | Commit was missing | applied |
| 5 | `references/phase3-implementation.md`, Procedure step 3 | Replace "Show in that message the content of any text file the user must create or copy." with "Do the setup yourself first (placeholder files in git-ignored folders, the dev server), never overwriting a user's file, and say what you added. Show the content of any text file the user must still create or copy." | Records what worked; coming Practice view issues need a track file | applied |

## Skill changes applied

All five, as written in the table. User, 2026-12-28: "Apply all".

## Status: APPROVED
