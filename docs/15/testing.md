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
| AC3 | Duration within 1% (0.00%); 440 Hz within 2.7 cents; by ear, see below | listening page, `measure -- --only=pitch` | **miss**: low E is 16 cents at 50% (limit 10), accepted by the user |
| AC4 | One recommendation with reasons, trade-off, risks and why not the others | `findings.md` | pass |
| AC5 | Fresh clone at `b109d3b`, both `npm ci`, `measure -- --only=echo` gave the same table. The other sections were not rerun from the clone | spike README | pass for the section rerun |
| AC6 | 20 changes with pause and seek: 2 ms. A report 60 ms wrong fails. User: no clicks or gaps | `measure -- --only=position`, "Run 20 changes" | pass |
| AC7 | "How each would fit the player" covers commands, end, position, reset, looping and recording | `findings.md` | pass. Loop points and recording sync not tried |
| AC8 | "Missed thresholds of the recommended approach", and next steps under Risks | `findings.md` | pass |
| AC9 | No `spikes` import in `src/`; root packages unchanged; `verify.sh` passes; dev server started without the spike's packages | app unchanged | pass |
| AC10 | `git diff main` lists no audio or binary file; no track title tracked; no third-party code copied | repository | pass |

## Human verification

- 2026-12-30, at `2ab13d8`, Chrome 159: all three approaches, three tracks, 36 ratings, 20 changes.
  Asked about pitch and controls for Signalsmith (then `cheaper`): "Yes, both fine".
- 2026-12-30, at `4483681`, Chrome 159: the two Signalsmith presets blind on two tracks (16 ratings,
  20 changes). Default: "Pitch sounds a little off" at 50% on one track, otherwise no complaint.

## Gaps

- With the default preset the user has not been asked separately about play, pause, seek, stop and
  end of track. The engine code is the same as with `cheaper`.
- The clicks of `cheaper` are measured; that they are what the user heard is not proven.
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
