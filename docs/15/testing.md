# Issue 15: Testing

## End-to-end coverage

A spike: the app does not change and nothing in `src/` uses the spike, so there are no new specs in
`e2e/`, no built-app project for the app and no tester agent. A spec there would make the app's suite
depend on the spike's own packages. The evidence is the measure command (real Chromium, with controls
that must fail) and the user's listening test. Tables are in `findings.md`.

| AC | Evidence | Reachable by the user via | Result |
|----|----------|---------------------------|--------|
| AC1 | Three approaches compared at 50, 75, 100 and 120% | `npm --prefix spikes/15-tempo run measure` | pass |
| AC2 | Scores per clip and tempo, CPU, dropouts, latency, licences | `findings.md`; scores from the listening page | pass |
| AC3 | Duration within 1% (0.40% worst for Signalsmith); 440 and 1318.5 Hz exact; by ear "Yes, both fine" | listening page, `measure -- --only=pitch` | **miss**: low E at 50% is 19 cents (limit 10), accepted by the user |
| AC4 | One recommendation with reasons, trade-off, risks and why not the others | `findings.md` | pass |
| AC5 | Fresh clone at `b109d3b`, both `npm ci`, `measure -- --only=echo` gave the same table. The other sections were not rerun from the clone | spike README | pass for the section rerun |
| AC6 | 20 changes with pause and seek: main bursts 1 ms, raw 64 ms (echo copies). A report 60 ms wrong fails both ways. User: no gaps or clicks | `measure -- --only=position`, "Run 20 changes" | pass on main bursts; raw figure reported |
| AC7 | "How each would fit the player" covers commands, end, position, reset, looping and recording | `findings.md` | pass. Loop points and recording sync not tried |
| AC8 | "Missed thresholds of the recommended approach", and next steps under Risks | `findings.md` | pass |
| AC9 | No `spikes` import in `src/`; root packages unchanged; `verify.sh` passes; dev server started without the spike's packages | app unchanged | pass |
| AC10 | `git diff main` lists no audio or binary file; no track title tracked; no third-party code copied | repository | pass |

## Human verification

2026-12-30, at `2ab13d8`, Chrome 159: the user rated all three engines at four tempos on three of
their own tracks (36 ratings), ran the 20 changes, and answered "Yes, both fine" to whether the pitch
held with Signalsmith and whether play, pause, seek, stop and end of track behaved.

## Gaps

- Cause of the crackling at 50% and 75% is not known; no measure detects it.
- Dropouts were run at 50% only.
- Edge and the user's Chrome were not used for measurements (Playwright Chromium 161). A generated
  `.m4a` was played in Chrome 159 and Edge 159 while building.
- Listening scores cannot be reproduced by a command.

## Verification

Full `verify.sh` reused: nothing outside `docs/15` and `.claude` has changed since it.

```
RESULT step=lint exit=0
RESULT step=typecheck exit=0
RESULT step=test exit=0        (1466 passed)
RESULT step=build exit=0
RESULT step=test:e2e exit=0    (439 passed, 41 skipped)
RESULT commit=08b9a4c dirty=0
```

## Status: APPROVED
