# Issue 15: Code Review

## Review rounds

### Round 1
Reviewer model: opus  |  Commit: `8d3f6b7`

| Finding | Severity | Outcome | Verified by |
|---------|----------|---------|-------------|
| 1. The pitch test counted a click as an extra cycle, giving `cheaper` a false 19 cent miss on low E | high | fixed, `f74f17d` | synthetic spike passes; +10.2 cents, octave, silence and wobble still fail |
| 2. `cheaper` adds clicks that the default does not, and nothing measured it | high | click and peak test added, `4b6d464`; user rated both presets blind and chose the default, `e02e909` | controls: one moved sample is counted; a 1.1 peak is counted |
| 3. Tempo-change latency distorted by burst copies | medium | fixed, `803bce6` | synthetic change of 140 ms read correctly |
| 4. Duration error came from burst copies | low | fixed, `2a50727` | a 2% wrong tempo still fails |
| 5. Echo energy reported only the maximum | low | fixed, `e27c473` | median and maximum of synthetic cases |
| 6. Play-latency excess 20 ms too low | low | fixed, `97b3292` | plain row shows its own 20 ms |
| 7. "0.45 Hz at every tempo" was wrong at 50% | low | fixed in `findings.md` and the engine comment | code-reading only |

Found while fixing, same shape: the fixed-delay table used every piece of a burst (`6041126`), and a
silent window could be hidden in the worst pitch figure (`8434697`).

### Round 2
Reviewer model: opus  |  Commits: `8d3f6b7..500e2a7`

All seven round 1 findings confirmed fixed. No high or medium findings.

| Finding | Severity | Outcome | Verified by |
|---------|----------|---------|-------------|
| 1. Findings stated as fact that the crackling was the preset's clicks | low | reworded | code-reading only |
| 2. Second listening test did not say the listener knew what each preset did | low | disclosed | code-reading only |
| 3. "About 0.45 Hz" left in an engine comment | low | fixed, `9b104d3` | code-reading only |
| 4. "Two to three times higher" CPU was inexact | low | reworded | code-reading only |

The round 2 fixes are wording and one comment, and were not re-reviewed.

## Final state

Clean. Accepted by the user with the recommendation: low E up to 16 cents sharp. Passed to #16 as
risks: that pitch offset, and output above full scale.

## Verification

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0        (1466 passed)
RESULT step=build exit=0
RESULT step=test:e2e exit=0    (439 passed)
RESULT commit=9b104d3 dirty=0
```

## Status: APPROVED
