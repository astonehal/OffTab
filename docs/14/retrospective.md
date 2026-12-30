# Issue 14: Retrospective

## Blockers and lessons

- No phase was blocked and every gate was approved first time. The early look (T5), the pause and
  resume, and the one-question scope check worked as written.
- The full check (about 6 minutes) ran more often than needed: before `implementation.md` and while
  writing `review.md` only docs had changed. The reuse rule sits in phase 4, and nothing says who
  does the full run.
- A drag was designed only for the normal case, not for the track ending or the slider being
  disabled during or at the start of it. Review round 1 found the first, round 2 the second. #17
  and #20 could have the same gap.
- Subagents stopped to wait for their own background commands. The default 2-minute limit is shorter
  than the full check (the link is likely, not proven).
- The project profile still says the server only lists `tracks/`.
- One-off, no change: the optional try-out step needed a follow-up question; the only user track was
  a 0-byte file, covered by a generated tone.

## Proposed skill changes

Paths are inside `.claude/skills/react-issue-sdlc/` unless they start with `.claude/`. No approval
gate is added or removed. Changes 1 to 4 belong together.

| # | File | Change | Rationale | Disposition |
|---|------|--------|-----------|-------------|
| 1 | `SKILL.md`, new "Full check" section | Only the main thread runs the full `verify.sh`; wherever a phase asks for it, reuse the last clean run if only this issue's docs or `.claude` changed since | One rule every phase sees | applied |
| 2 | `references/phase4-testing.md`, step 4 | Replace the old copy of the reuse rule with a pointer; the tester runs the repeat runs | Removes duplication | applied |
| 3 | `references/phase3-implementation.md`, `phase5-review.md` | Point to "Full check" | Phase 3 had no reuse rule | applied |
| 4 | `.claude/agents/react-tdd-implementer.md`, `react-e2e-tester.md` | Foreground with a 10-minute timeout, never end the turn while a command runs, leave the full check to the main thread | Stops duplicate runs and early stops | applied |
| 5 | `references/phase2-design.md`, Design rules | For an action that lasts (drag, recording), state what happens if the track ends, another loads, the control is disabled or the view unmounts; a disabled range still gets `pointerdown` in Chromium | Two review rounds came from this | applied |
| 6 | `references/project.md`, Layout | `server/` lists `tracks/` and serves its audio files | Out of date | applied |

## Skill changes applied

All six, approved by the user on 2026-12-30: the "Full check" section and the pointers to it, the
agent command rules, the design rule for lasting actions, and the `server/` line in the profile.

## Status: APPROVED
