# Issue 15: Retrospective

## Blockers and lessons

- No phase was blocked for long. The preset changed twice, both times by the user's choice, recorded
  as design amendments without extra gates.
- A measurement fault was reported as a real miss (`cheaper`, 19 cents on low E): a click was counted
  as an extra cycle. One 200 ms window reading 113 cents against that mean was a warning sign.
- The controls were too clean. None carried a flaw a candidate might add, so clicks and faint burst
  copies distorted several figures. Most of review round 1 was about this.
- The user reported crackling, but nothing measured clicks until review. That cost a second listening
  session, a changed recommendation and a large rewrite of the findings.
- Live measurements played sound without warning the user.
- Phase 4 had no instructions for a spike, so what to skip was improvised.
- Pause and resume worked: after a forced restart of the PC, the pause note was enough.

## Proposed skill changes

Paths are under `.claude/skills/react-issue-sdlc/`.

| # | File | Change | Rationale | Disposition |
|---|------|--------|-----------|-------------|
| 1 | `references/phase2-design.md`, Spikes | Each measure has controls: a known-right input, a known-wrong one, and a right one carrying a flaw a candidate could add (a click, an echo, a silent stretch) | Clean controls passed while measures were wrong | applied |
| 2 | `references/phase3-implementation.md`, Spikes | Confirm a missed threshold or odd figure by a second method before reporting it or asking the user to choose because of it; until then call it "unconfirmed" | The false 19 cent miss reached the user | applied |
| 3 | `references/phase3-implementation.md`, Spikes | A flaw the user reports that no measure shows gets a measure, with a control that must fail, before the recommendation is written | The crackling was not measured until review | applied |
| 4 | `SKILL.md`, Running servers | Before a run that plays sound, opens a window or needs the machine idle, tell the user, and say how long it takes if known | Sound played without warning | applied |
| 5 | `references/phase4-testing.md`, Issues with no UI; `SKILL.md`, Spike issues | A spike writes no new specs: map each AC to the measure command, `findings.md` or the user's own test, and rerun one comparison from a fresh clone | The next spike need not improvise | applied |

Considered and not proposed: an extra review of the measuring code before the findings are drafted
(changes 1-3 target the same causes more cheaply).

## Skill changes applied

All five, in `542a1d7`.

## Status: APPROVED
