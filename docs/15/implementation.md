# Issue 15: Implementation

## Tasks

| ID | Type | Result | Notes |
|----|------|--------|-------|
| T1 | claude-code | done | Spike scaffold, packages, `optimizeDeps` line, signals and analysis; `144a060`. No TDD (spike) |
| T2 | claude-code | done | Three engines; `27c5895`. Signalsmith preset: `cheaper` (`2ab13d8`), then default after review (`e02e909`), both at the user's choice |
| T3 | claude-code | done | Measure runner; `799d872` |
| T4 | claude-code | done | Latency, position, dropouts, built app; `d29abbe`. Echo count and main-burst error; `c728e32` |
| T5 | claude-code | done | Listening page and README; `79a6422`. Screenshot checked by Claude, not shown to the user before they used the page |
| T6 | claude-code | done | `docs/15/findings.md`; `8a9cfbd`, rewritten after review |
| T7 | human | done | 2026-12-30, at `2ab13d8`, Chrome 159: 36 ratings on three of the user's tracks, pasted into the chat. Pitch held and controls behaved for Signalsmith: "Yes, both fine" |

## Blockers encountered

- With the `cheaper` preset the position test failed (64 ms). Cause: faint copies of each burst at
  50%. See the design amendment and `findings.md`.
- The user was not warned that the live measurements play sound through the speakers.

## Open decisions and deferred findings

| Item | Raised | Decider | State |
|------|--------|---------|-------|
| Signalsmith preset to hear | T6, 2026-12-30 | user | done |
| Low E misses the 10 cent limit with the default preset (16 cents at 50%) | review round 1 | user | owner-accepted |
| Crackling heard with `cheaper` | T7, 2026-12-30 | user | done: probably the preset's clicks (not proven); default chosen |
| Output can exceed full scale | review round 1 | #16 | done: recorded as a risk in `findings.md` |

## Verification

Full `verify.sh` at `08b9a4c`, clean tree:

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0        (1466 passed)
RESULT step=build exit=0
RESULT step=test:e2e exit=0    (439 passed, 41 skipped)
RESULT commit=08b9a4c dirty=0
```

Also checked: nothing in `src/`, `server/` or `e2e/` refers to `spikes`; root `package.json` and lock
file are unchanged; no audio file or track title is tracked by git; the app's dev server started with
the spike's packages absent.

## Status: APPROVED
