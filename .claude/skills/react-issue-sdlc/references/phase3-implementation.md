# Phase 3: Implementation

Goal: execute the task graph test-first, leaving the branch committed, pushed and green.

## Before starting

Run `verify.sh` on the fresh branch. A failure here belongs to the default branch: fix it in its
own commit first. Before issue #1 there is nothing to verify.

## Procedure

1. Group the yaml tasks into dependency waves.
2. `claude-code` tasks: one `react-tdd-implementer` each. Run a wave in parallel only when the
   tasks share no files and each uses `isolation: "worktree"`; merge each branch back, run
   `verify.sh`, and remove the worktree before the next wave. Otherwise run them one at a time.
   Small tasks in strict sequence may share one implementer, one commit per task.
   Each prompt carries: issue number, task row, the ACs it covers, the architecture notes and
   interfaces, and the commands from the profile.
3. `human` tasks: the user does them. Give numbered steps with the expected result of each,
   saying in plain words where to look ("the browser's own tab, at the top of the window"),
   batched into one message, and wait. Do the setup yourself first (placeholder files in
   git-ignored folders, the dev server), never overwriting a user's file, and say what you added.
   Show the content of any text file the user must still create or copy. Never tick one off with your own automation.
4. A blocker or a wrong design assumption: amend (see phase 2) before building further on it.
5. Before the gate:
   - `bash .claude/skills/react-issue-sdlc/scripts/verify.sh` on a clean tree, all `exit=0`, or
     reuse a run ("Full check" in `SKILL.md`).
   - Write `implementation.md` with those results and commit it.
   - `bash .claude/skills/react-issue-sdlc/scripts/check-phase3-gate.sh <n>` prints nothing (it needs
     the committed doc).
   - `git push -u origin issue-<n>`, run the gate.

## TDD contract (every claude-code task that changes code)

A documentation-only task needs no failing test; say so in its Notes.

1. Write the failing test. Name it `issue <n> AC<k>: <behaviour>`.
2. See it fail by assertion, not by a missing import: stub the new API with a wrong result first.
   A guard that passes from the start (an import, file-list or lint check) is proven by a temporary
   violation, removed before the commit.
3. Write the minimum code to pass, then refactor with tests green.
4. A test of "nothing happens" needs a positive control proving the action would otherwise have
   an effect.
5. Write expected values out from the AC or a cited source. Do not take them from the code's own
   constants, or only compare two copies of the same rule.
   A Playwright spec written in this phase also follows "Browser facts" and "Coverage principle"
   in `phase4-testing.md`: see each clause of the AC fail on a plausible wrong result (mirrored,
   reordered, wrong size), not only on a missing one. List in the task's Notes every stand-in, and
   every clause, mode or built-app run not seen to fail this way.
6. Run `verify.sh --no-e2e`; when every check passes, commit with the test:
   `feat(issue-<n>): T<k> <summary>`. Review fixes use the phase 5 message.

Only the user can relax this cadence; record it if they do.

## React and browser rules

- Query by role and accessible name; `data-testid` only when nothing else identifies it.
- Test behaviour a user sees, not state, class names or hook internals.
- jsdom has no real Web Audio, `MediaRecorder` or layout. Do not mock a whole audio graph and
  call that proof: test scheduling math as pure functions, and real audio behaviour in
  Playwright (or `OfflineAudioContext` in the browser).
- Fake timers do not move `AudioContext.currentTime`; inject the clock.
- No test depends on wall-clock sleeps. Await a condition. In Playwright, await a rendered
  element before `page.keyboard`, which does not wait for one.
- Test teardown: unmount and assert listeners, frames, nodes and streams are released.
- A console error or React warning in a test run is a failure.
- No `any`, `@ts-ignore` or `eslint-disable` without a comment giving the reason.

## Fix rules

- A new condition on a gate or state, or a fix for a flaky test: apply it to every place with the same shape, and list them.
- Any failing test, type error, lint error or build failure is fixed on this branch wherever it
  comes from, in its own commit. "Pre-existing" is not a disposition.
- A test that fails once and then passes is a defect until explained. If the fix loosens a check
  (tolerance, time limit, retries), show it still fails on the faintest wrong result the app could
  plausibly produce, using the app's own colours or values, and name at the gate what it now misses.
- Temporary logging is tagged `DIAG-<n>` and removed before the gate.

## Spikes

No TDD in `spikes/`. Each comparison must be re-runnable by one documented command, and the
numbers in `findings.md` come from those runs. Production code from the recommendation belongs
to the follow-up issue.

Before reporting a missed threshold or an odd figure (such as one window far from the mean), or
asking the user to choose because of it, confirm it by a second method, such as inspecting the
captured signal; until then call it "unconfirmed". A flaw the user reports that no measure shows
gets a measure, with a control that must fail, before the recommendation is written.

## Template

```markdown
# Issue <n>: Implementation

## Tasks

| ID | Type | Result | Notes |
|----|------|--------|-------|
| T1 | claude-code | done | tests, files, commit |
| T2 | human | done | date, commit tried, the user's words |

## Blockers encountered

## Open decisions and deferred findings

| Item | Raised | Decider | State |
|------|--------|---------|-------|
| ... | T1, date | user | open / done / owner-accepted |

## Verification

<verify.sh RESULT lines and commit hash>

## Status: DRAFT
```

A task the user chooses to postpone is `deferred by user (date, reason)` and named in the gate.
No `open` row passes the gate unless the user's own words defer it.
