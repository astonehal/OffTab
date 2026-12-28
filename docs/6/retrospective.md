# Issue 6: Retrospective

## Blockers and lessons

- No blockers. Every gate was approved first time and the review had no findings.
- The scale decisions reached the project profile late: approved with the requirements, but added
  with `implementation.md`. Issue #5 missed its decision too. No step says which commit.
- The full check (about 2 minutes) was repeated on unchanged code: after `e63a328` only documents
  and the skill's profile changed.
- The issue #5 rule for pure logic worked: no browser tester and no new specs were needed.
- One-off, no change: the implementer miscounted an expected total between RED and GREEN.

## Proposed skill changes

No approval gate is removed. Files are in `.claude/skills/react-issue-sdlc/`.

| # | File | Change | Rationale | Disposition |
|---|------|--------|-----------|-------------|
| 1 | `SKILL.md`, `references/project.md` | Record product decisions in the commit that approves the phase where they were made | Recurred (#5, #6) | applied |
| 2 | `references/phase4-testing.md`, `references/phase5-review.md` | Reuse the last full clean `verify.sh` result when only this issue's docs or `.claude` changed since (checked with `git diff --quiet`) | Repeats on every pure-logic issue | applied |

Considered and not proposed: merging the testing and review gates for small pure-logic issues. It
would remove an approval gate, and the issue #5 review did find things.

## Skill changes applied

Both, chosen by the user ("Apply both"):

1. `SKILL.md` Step 3 and `references/project.md`: decisions are recorded in the approval commit.
2. `references/phase4-testing.md` (step 4 and "Issues with no UI") and `references/phase5-review.md`
   (step 1): the last full clean check may be reused.

## Status: APPROVED
