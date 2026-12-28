# Issue 5: Retrospective

## Blockers and lessons

- No blockers. Requirements, design, implementation and testing were each approved first time.
- Asking the one key choice (spelled notes or pitch numbers) before the analyst ran worked; no
  criteria were rewritten.
- The "no React, no DOM" check (AC15) had holes found at three points: `HTMLElement` still
  type-checked, `.tsx` files and subfolders were skipped, and JSX could use React without an
  import. Trying temporary violations exposed the first.
- Docs lagged behind review fixes, as in issue #2. A rule for `testing.md` existed and was
  missed; there was none for `design.md`.
- Phase 4 contradicts itself for pure logic: step 1 launches the browser tester, while "Issues
  with no UI" says no new specs.
- The amendment rule did not cover a change the user chose when asked.
- The project profile did not record the spelled-notes decision, and its `typecheck` row was out
  of date.

## Proposed skill changes

Files are in `.claude/skills/react-issue-sdlc/`.

| # | File | Change | Rationale | Disposition |
|---|------|--------|-----------|-------------|
| 1 | `references/phase4-testing.md` | Pure logic skips the browser tester and the repeat runs | Contradiction in the reference | applied |
| 2 | `references/phase5-review.md` | Update and commit every doc a fix made out of date before re-review | Recurred (#2, #5) | applied |
| 3 | `references/phase2-design.md` | A change the user chose when asked needs no second gate | Unclear rule | applied |
| 4 | `references/project.md` | Add the spelled-notes decision | Later issues build on it | applied |
| 5 | `references/project.md` | Correct the `typecheck` row | The script changed in this issue | applied |

Considered and not proposed: a design rule that a check forbidding something lists the ways it
could be broken (one issue only so far); a rule about `cd` (happened once, no harm).

## Skill changes applied

All five rows above, in the `docs(skill)` commit of this issue.

## Status: APPROVED
